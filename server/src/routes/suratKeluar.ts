import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { QueryResultRow } from 'pg';
import { DatabaseNotConfiguredError, query } from '../db';
import { recordBusinessAudit } from '../audit/audit';
import { requireAuth } from '../middleware/requireAuth';
import { requireRole, requireRoleAudited } from '../middleware/requireRole';
import { parseIdParam } from '../validation/common';
import {
  parseSuratKeluarListQuery,
  validateSuratKeluarBody,
  type SuratKeluarInput,
  type SuratKeluarListQuery,
} from '../suratKeluar/validation';

/**
 * API Surat Keluar (Phase 2F-1) — meniru arsitektur API Surat Masuk.
 *
 *   GET    /api/surat-keluar       — list + pagination + filter (semua role)
 *   GET    /api/surat-keluar/:id   — detail (semua role)
 *   POST   /api/surat-keluar       — buat (admin)
 *   PUT    /api/surat-keluar/:id   — ubah (admin)
 *   DELETE /api/surat-keluar/:id   — soft delete (admin)
 *
 * Prinsip keamanan (identik Phase 2D-1):
 * - Authorization memakai requireAuth + requireRole; role dibaca dari
 *   database lewat session — bukan dari client.
 * - created_by diambil dari req.authUser (session); body client yang
 *   berisi created_by/id/created_at/deleted_at DIABAIKAN.
 * - Semua nilai user masuk lewat parameterized query ($1, $2, ...).
 *   Teks SQL yang dibangun dinamis HANYA berisi placeholder buatan kode
 *   dan kondisi WHERE konstan — tidak pernah nilai user.
 * - Soft delete: baris tidak pernah dihapus fisik (deleted_at).
 * - status_tte: vocabulary placeholder skema (komentar migration 001:
 *   nilai final menyusul phase TTE). API memakai token 'manual' |
 *   'elektronik' | 'belum' (default); frontend memetakannya ke label
 *   'Manual / Basah' dan 'TTE (Elektronik)'.
 * - tanggal_kirim: kolom dari migration 004 (nullable untuk baris lama;
 *   baca selalu COALESCE ke tanggal_surat agar tipe data string stabil).
 * - Pesan error aman; detail database hanya lewat errorHandler.
 */

export const suratKeluarRouter = Router();

/** Kolom SELECT dipakai ulang agar bentuk respons konsisten. */
const SELECT_COLUMNS = `
    id, nomor_surat, tanggal_surat::text AS tanggal_surat,
    COALESCE(tanggal_kirim, tanggal_surat)::text AS tanggal_kirim,
    tujuan_instansi, perihal, jenis_surat, sifat_surat,
    penandatangan, status_tte, keterangan,
    created_by, created_at, updated_at`;

const NOT_FOUND_MESSAGE = 'Surat keluar tidak ditemukan.';

interface SuratKeluarRow extends QueryResultRow {
  id: string;
  nomor_surat: string;
  tanggal_surat: string;
  tanggal_kirim: string;
  tujuan_instansi: string;
  perihal: string;
  jenis_surat: string;
  sifat_surat: string;
  penandatangan: string | null;
  status_tte: string;
  keterangan: string | null;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

/** Bentuk respons JSON per surat (tanpa kolom deleted_at — selalu NULL di sini). */
function toJson(row: SuratKeluarRow) {
  return {
    id: Number(row.id),
    nomor_surat: row.nomor_surat,
    tanggal_surat: row.tanggal_surat,
    tanggal_kirim: row.tanggal_kirim,
    tujuan_instansi: row.tujuan_instansi,
    perihal: row.perihal,
    jenis_surat: row.jenis_surat,
    sifat_surat: row.sifat_surat,
    penandatangan: row.penandatangan,
    status_tte: row.status_tte,
    keterangan: row.keterangan,
    created_by: Number(row.created_by),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Error tak terduga: 503 bila database belum dikonfigurasi, selain itu lempar ke errorHandler (500 generik). */
function respondError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof DatabaseNotConfiguredError) {
    res.status(503).json({ error: 'Database belum dikonfigurasi di server.' });
    return;
  }
  next(err);
}

/** Escape karakter khusus LIKE (% _ \) agar input user jadi teks literal. */
function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Bangun WHERE untuk list. Hanya placeholder $n (buatan kode) dan
 * kondisi konstan yang masuk teks SQL — semua nilai user dikirim
 * terpisah lewat `params` (parameterized).
 */
function buildWhere(filters: SuratKeluarListQuery): { clause: string; params: unknown[] } {
  const conditions: string[] = ['deleted_at IS NULL'];
  const params: unknown[] = [];

  if (filters.q) {
    params.push(`%${escapeLike(filters.q)}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(nomor_surat ILIKE ${p} ESCAPE '\\'` +
        ` OR tujuan_instansi ILIKE ${p} ESCAPE '\\'` +
        ` OR perihal ILIKE ${p} ESCAPE '\\'` +
        ` OR penandatangan ILIKE ${p} ESCAPE '\\')`,
    );
  }
  if (filters.jenis_surat) {
    params.push(filters.jenis_surat);
    conditions.push(`jenis_surat = $${params.length}`);
  }
  if (filters.sifat_surat) {
    params.push(filters.sifat_surat);
    conditions.push(`sifat_surat = $${params.length}`);
  }
  if (filters.status_tte) {
    params.push(filters.status_tte);
    conditions.push(`status_tte = $${params.length}`);
  }
  // Filter bulan/periode: cocok bila TANGGAL SURAT atau TANGGAL KIRIM
  // berada dalam rentang — meniru perilaku filter lokal prototipe
  // (matchSurat || matchCatat).
  if (filters.tanggal_dari && filters.tanggal_sampai) {
    params.push(filters.tanggal_dari, filters.tanggal_sampai);
    const d = `$${params.length - 1}`;
    const s = `$${params.length}`;
    conditions.push(`((tanggal_surat BETWEEN ${d} AND ${s}) OR (tanggal_kirim BETWEEN ${d} AND ${s}))`);
  } else if (filters.tanggal_dari) {
    params.push(filters.tanggal_dari);
    conditions.push(`(tanggal_surat >= $${params.length} OR tanggal_kirim >= $${params.length})`);
  } else if (filters.tanggal_sampai) {
    params.push(filters.tanggal_sampai);
    conditions.push(`(tanggal_surat <= $${params.length} OR tanggal_kirim <= $${params.length})`);
  }

  return { clause: conditions.join(' AND '), params };
}

/**
 * GET /api/surat-keluar
 * Wajib login; semua role valid boleh membaca.
 * Pagination server-side (page=1, limit=20, maks 100) dan sorting
 * deterministik (created_at DESC, id DESC). Hanya baris aktif.
 */
suratKeluarRouter.get(
  '/surat-keluar',
  requireAuth,
  requireRole('admin', 'petugas', 'pimpinan'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = parseSuratKeluarListQuery(
        new URL(req.originalUrl, 'http://localhost').searchParams,
      );
      if (parsed.ok === false) {
        res.status(400).json({ error: parsed.message });
        return;
      }
      const filters = parsed.value;
      const { clause, params } = buildWhere(filters);

      const listSql = `
        SELECT ${SELECT_COLUMNS}
        FROM surat_keluar
        WHERE ${clause}
        ORDER BY created_at DESC, id DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
      const countSql = `SELECT count(*)::int AS total FROM surat_keluar WHERE ${clause}`;

      const [list, count] = await Promise.all([
        query<SuratKeluarRow>(listSql, [...params, filters.limit, filters.offset]),
        query<{ total: number }>(countSql, params),
      ]);

      const total = count.rows[0]?.total ?? 0;
      res.status(200).json({
        data: list.rows.map(toJson),
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total,
          totalPages: Math.ceil(total / filters.limit),
        },
      });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);

/**
 * GET /api/surat-keluar/:id
 * Wajib login; semua role valid. 404 bila tidak ada / sudah soft-deleted.
 */
suratKeluarRouter.get(
  '/surat-keluar/:id',
  requireAuth,
  requireRole('admin', 'petugas', 'pimpinan'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id.ok === false) {
        res.status(400).json({ error: id.message });
        return;
      }

      const result = await query<SuratKeluarRow>(
        `SELECT ${SELECT_COLUMNS} FROM surat_keluar WHERE id = $1 AND deleted_at IS NULL`,
        [id.value],
      );
      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ error: NOT_FOUND_MESSAGE });
        return;
      }
      res.status(200).json({ data: toJson(row) });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);

/**
 * POST /api/surat-keluar
 * Wajib login; hanya admin.
 * created_by WAJIB dari session (req.authUser.id) — bukan dari body.
 */
suratKeluarRouter.post(
  '/surat-keluar',
  requireAuth,
  requireRoleAudited({ action: 'surat_keluar.create', entityType: 'surat_keluar' }, 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = validateSuratKeluarBody(req.body);
      if (input.ok === false) {
        res.status(400).json({ error: input.message });
        return;
      }
      const actor = req.authUser;
      if (!actor) {
        // Pertahanan ganda; requireAuth sudah menjamin ini terisi.
        res.status(401).json({ error: 'Belum login.' });
        return;
      }

      const result = await query<SuratKeluarRow>(
        `INSERT INTO surat_keluar
           (nomor_surat, tanggal_surat, tanggal_kirim, tujuan_instansi, perihal,
            jenis_surat, sifat_surat, penandatangan, status_tte, keterangan, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING ${SELECT_COLUMNS}`,
        [...buildContentParams(input.value), actor.id],
      );
      const created = result.rows[0] as SuratKeluarRow;
      // INSERT sudah commit → aman dicatat sebagai audit SEBELUM respons.
      await recordBusinessAudit(req, {
        action: 'surat_keluar.create',
        entityType: 'surat_keluar',
        entityId: Number(created.id),
        description: `Surat keluar dibuat (${created.nomor_surat}).`,
        details: { nomor_surat: created.nomor_surat },
      });
      res.status(201).json({ data: toJson(created) });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);

/**
 * PUT /api/surat-keluar/:id
 * Wajib login; hanya admin; hanya surat aktif.
 * Full-replace dengan validasi sama ketatnya dengan POST.
 * id / created_by / created_at / deleted_at TIDAK PERNAH diubah
 * (tidak dibaca dari body); updated_at diperbarui oleh trigger DB.
 */
suratKeluarRouter.put(
  '/surat-keluar/:id',
  requireAuth,
  requireRoleAudited({ action: 'surat_keluar.update', entityType: 'surat_keluar' }, 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id.ok === false) {
        res.status(400).json({ error: id.message });
        return;
      }
      const input = validateSuratKeluarBody(req.body);
      if (input.ok === false) {
        res.status(400).json({ error: input.message });
        return;
      }

      const result = await query<SuratKeluarRow>(
        `UPDATE surat_keluar
            SET nomor_surat = $1, tanggal_surat = $2, tanggal_kirim = $3,
                tujuan_instansi = $4, perihal = $5, jenis_surat = $6,
                sifat_surat = $7, penandatangan = $8, status_tte = $9,
                keterangan = $10
          WHERE id = $11 AND deleted_at IS NULL
          RETURNING ${SELECT_COLUMNS}`,
        [...buildContentParams(input.value), id.value],
      );
      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ error: NOT_FOUND_MESSAGE });
        return;
      }
      // UPDATE sudah commit → aman dicatat sebagai audit SEBELUM respons.
      await recordBusinessAudit(req, {
        action: 'surat_keluar.update',
        entityType: 'surat_keluar',
        entityId: Number(row.id),
        description: `Surat keluar diperbarui (${row.nomor_surat}).`,
        details: { nomor_surat: row.nomor_surat },
      });
      res.status(200).json({ data: toJson(row) });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);

/**
 * DELETE /api/surat-keluar/:id
 * Wajib login; hanya admin. SOFT DELETE (deleted_at = now()),
 * baris tidak pernah dihapus fisik. 404 bila sudah terhapus/tidak ada.
 */
suratKeluarRouter.delete(
  '/surat-keluar/:id',
  requireAuth,
  requireRoleAudited({ action: 'surat_keluar.delete', entityType: 'surat_keluar' }, 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id.ok === false) {
        res.status(400).json({ error: id.message });
        return;
      }

      const result = await query(
        'UPDATE surat_keluar SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL',
        [id.value],
      );
      if ((result.rowCount ?? 0) === 0) {
        res.status(404).json({ error: NOT_FOUND_MESSAGE });
        return;
      }
      // Soft delete sudah commit → dicatat sebagai audit (soft_delete: true).
      await recordBusinessAudit(req, {
        action: 'surat_keluar.delete',
        entityType: 'surat_keluar',
        entityId: id.value,
        description: 'Surat keluar dihapus (soft delete).',
        details: { soft_delete: true },
      });
      res.status(200).json({ status: 'ok', message: 'Surat keluar berhasil dihapus.' });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);

/** Urutan isi konten surat ($1..$10) — dipakai INSERT (+$11 created_by) dan UPDATE (+$11 id). */
function buildContentParams(input: SuratKeluarInput): unknown[] {
  return [
    input.nomor_surat,
    input.tanggal_surat,
    input.tanggal_kirim,
    input.tujuan_instansi,
    input.perihal,
    input.jenis_surat,
    input.sifat_surat,
    input.penandatangan,
    input.status_tte,
    input.keterangan,
  ];
}
