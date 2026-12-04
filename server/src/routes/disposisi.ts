import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { QueryResultRow } from 'pg';
import { DatabaseNotConfiguredError, query } from '../db';
import { recordBusinessAudit } from '../audit/audit';
import { requireAuth } from '../middleware/requireAuth';
import { requireRole, requireRoleAudited } from '../middleware/requireRole';
import { parseIdParam } from '../validation/common';
import {
  parseStatusBody,
  validateDisposisiBody,
} from '../disposisi/validation';

/**
 * API Disposisi (Phase 2G-1) — integrasi tabel `disposisi` (sejak migrasi 001,
 * ditopang migrasi 005 untuk kompatibilitas UI).
 *
 *   GET    /api/surat-masuk/:id/disposisi      — riwayat disposisi 1 surat (semua role)
 *   POST   /api/surat-masuk/:id/disposisi      — buat disposisi baru (admin)
 *   GET    /api/disposisi/:id                  — detail 1 baris disposisi (semua role)
 *   PUT    /api/disposisi/:id/status           — perbarui status tindak lanjut (admin)
 *
 * Prinsip keamanan (identik pola routes/suratMasuk.ts):
 * - requireAuth + requireRole; role dibaca dari database lewat session.
 * - from_user_id SELALU dari session (req.authUser) — body client yang
 *   berisi from_user_id/status/created_at DIABAIKAN.
 * - Semua nilai user lewat parameterized query ($1, $2, ...).
 * - Tidak ada endpoint DELETE permanen: baris disposisi tidak dihapus;
 *   hapus surat pun hanya soft delete (FK RESTRICT menjaga baris).
 * - Setiap operasi = SATU statement tulis (INSERT/UPDATE) → atomik tanpa
 *   transaksi eksplisit; pemeriksaan keberadaan surat adalah READ terpisah
 *   yang tidak menambah perubahan yang harus konsisten.
 * - Pesan error aman; detail database hanya lewat errorHandler.
 */

export const disposisiRouter = Router();

/** Kolom SELECT dipakai ulang agar bentuk respons konsisten (list & detail). */
const SELECT_COLUMNS = `
    d.id, d.surat_masuk_id, d.from_user_id, uf.full_name AS from_full_name,
    d.to_user_id, ut.full_name AS to_full_name, d.kepada_teks,
    d.instruksi, d.catatan, d.status, d.created_at, d.completed_at`;

/** JOIN ke users: dari = wajib (FK NOT NULL), ke = opsional (to_user_id nullable). */
const FROM_USERS = `
  FROM disposisi d
  JOIN users uf ON uf.id = d.from_user_id
  LEFT JOIN users ut ON ut.id = d.to_user_id`;

const SURAT_NOT_FOUND = 'Surat masuk tidak ditemukan.';
const DISP_NOT_FOUND = 'Disposisi tidak ditemukan.';

interface DisposisiRow extends QueryResultRow {
  id: string;
  surat_masuk_id: string;
  from_user_id: string;
  from_full_name: string;
  to_user_id: string | null;
  to_full_name: string | null;
  kepada_teks: string | null;
  instruksi: string;
  catatan: string | null;
  status: string;
  created_at: Date;
  completed_at: Date | null;
}

/** Bentuk respons JSON per baris (tanpa kolom internals lain — tidak ada). */
function toJson(row: DisposisiRow) {
  return {
    id: Number(row.id),
    surat_masuk_id: Number(row.surat_masuk_id),
    from_user_id: Number(row.from_user_id),
    from_full_name: row.from_full_name,
    to_user_id: row.to_user_id === null ? null : Number(row.to_user_id),
    to_full_name: row.to_full_name,
    kepada_teks: row.kepada_teks,
    instruksi: row.instruksi,
    catatan: row.catatan,
    status: row.status,
    created_at: row.created_at,
    completed_at: row.completed_at,
  };
}

/** Error tak terduga: 503 bila database belum dikonfigurasi, selain itu ke errorHandler. */
function respondError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof DatabaseNotConfiguredError) {
    res.status(503).json({ error: 'Database belum dikonfigurasi di server.' });
    return;
  }
  next(err);
}

/** True bila error PostgreSQL adalah pelanggaran FK (23503) — surat/user sudah hilang. */
function isFkViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { code?: unknown }).code === '23503'
  );
}

/** Surat masuk ada & aktif (bukan soft-deleted)? */
async function suratMasukAktif(id: number): Promise<boolean> {
  const result = await query<{ id: string }>(
    'SELECT id FROM surat_masuk WHERE id = $1 AND deleted_at IS NULL',
    [id],
  );
  return result.rows.length > 0;
}

/** Ambil 1 baris disposisi lengkap (untuk respons tulis setelah INSERT/UPDATE). */
async function selectById(id: number): Promise<DisposisiRow | undefined> {
  const result = await query<DisposisiRow>(
    `SELECT ${SELECT_COLUMNS} ${FROM_USERS} WHERE d.id = $1`,
    [id],
  );
  return result.rows[0];
}

/**
 * GET /api/surat-masuk/:id/disposisi
 * Wajib login; semua role (UI: "dapat dipantau oleh semua staf").
 * 400 bila id tidak valid; 404 bila surat tidak ada / soft-deleted.
 * Urutan kronologis (created_at ASC, id ASC) untuk timeline.
 */
disposisiRouter.get(
  '/surat-masuk/:id/disposisi',
  requireAuth,
  requireRole('admin', 'petugas', 'pimpinan'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id.ok === false) {
        res.status(400).json({ error: id.message });
        return;
      }
      if (!(await suratMasukAktif(id.value))) {
        res.status(404).json({ error: SURAT_NOT_FOUND });
        return;
      }

      const result = await query<DisposisiRow>(
        `SELECT ${SELECT_COLUMNS} ${FROM_USERS}
          WHERE d.surat_masuk_id = $1
          ORDER BY d.created_at ASC, d.id ASC`,
        [id.value],
      );
      res.status(200).json({ data: result.rows.map(toJson) });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);

/**
 * POST /api/surat-masuk/:id/disposisi
 * Wajib login; hanya admin (pimpinan read-only — pola proyek).
 * from_user_id SELALU dari session; to_user_id NULL (tujuan teks bebas
 * dari form UI disimpan di kepada_teks — migrasi 005).
 * status default 'menunggu' & completed_at NULL dari DEFAULT kolom.
 */
disposisiRouter.post(
  '/surat-masuk/:id/disposisi',
  requireAuth,
  requireRoleAudited({ action: 'disposisi.create', entityType: 'disposisi' }, 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id.ok === false) {
        res.status(400).json({ error: id.message });
        return;
      }
      const input = validateDisposisiBody(req.body);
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
      if (!(await suratMasukAktif(id.value))) {
        res.status(404).json({ error: SURAT_NOT_FOUND });
        return;
      }

      const inserted = await query<{ id: string }>(
        `INSERT INTO disposisi (surat_masuk_id, from_user_id, kepada_teks, instruksi, catatan)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [id.value, actor.id, input.value.kepada, input.value.instruksi, input.value.catatan],
      );
      const row = await selectById(Number(inserted.rows[0].id));
      if (!row) {
        res.status(500).json({ error: 'Gagal menyimpan disposisi.' });
        return;
      }
      // INSERT sudah commit → aman dicatat sebagai audit SEBELUM respons.
      // details hanya memuat id surat induk — instruksi/catatan isi disposisi
      // TIDAK disalin ke audit (bukan metadata minimum yang diperlukan).
      await recordBusinessAudit(req, {
        action: 'disposisi.create',
        entityType: 'disposisi',
        entityId: Number(row.id),
        description: 'Disposisi dibuat.',
        details: { surat_masuk_id: Number(row.surat_masuk_id) },
      });
      res.status(201).json({ data: toJson(row) });
    } catch (err) {
      // FK terlepas (surat dihapus di antara pemeriksaan & INSERT) → 404.
      if (isFkViolation(err)) {
        res.status(404).json({ error: SURAT_NOT_FOUND });
        return;
      }
      respondError(err, res, next);
    }
  },
);

/**
 * GET /api/disposisi/:id
 * Wajib login; semua role. 404 bila baris tidak ada ATAU suratnya
 * sudah soft-deleted (disposisi surat terhapus tidak ditampilkan).
 */
disposisiRouter.get(
  '/disposisi/:id',
  requireAuth,
  requireRole('admin', 'petugas', 'pimpinan'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id.ok === false) {
        res.status(400).json({ error: id.message });
        return;
      }

      const result = await query<DisposisiRow>(
        `SELECT ${SELECT_COLUMNS} ${FROM_USERS}
          JOIN surat_masuk sm ON sm.id = d.surat_masuk_id AND sm.deleted_at IS NULL
          WHERE d.id = $1`,
        [id.value],
      );
      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ error: DISP_NOT_FOUND });
        return;
      }
      res.status(200).json({ data: toJson(row) });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);

/**
 * PUT /api/disposisi/:id/status
 * Wajib login; hanya admin. Body: { status: 'menunggu' | 'selesai' }.
 * completed_at diisi otomatis saat 'selesai' dan dikosongkan saat 'menunggu'
 * (satu UPDATE → atomik; tanpa transaksi eksplisit).
 */
disposisiRouter.put(
  '/disposisi/:id/status',
  requireAuth,
  requireRoleAudited(
    { action: 'disposisi.status_update', entityType: 'disposisi' },
    'admin',
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = parseIdParam(req.params.id);
      if (id.ok === false) {
        res.status(400).json({ error: id.message });
        return;
      }
      const input = parseStatusBody(req.body);
      if (input.ok === false) {
        res.status(400).json({ error: input.message });
        return;
      }

      // Status sudah divalidasi menjadi tepi satu nilai whitelist
      // ('menunggu' | 'selesai') → dipakai sebagai literal SQL konstan
      // (bukan nilai user). Dua cabang terpisah menghindari parameter $n
      // ganda konteks (error 42P08 ambiguous_parameter pada CASE WHEN $1).
      const sql =
        input.value.status === 'selesai'
          ? `UPDATE disposisi
                SET status = 'selesai', completed_at = now()
              WHERE id = $1
                AND EXISTS (
                  SELECT 1 FROM surat_masuk sm
                   WHERE sm.id = disposisi.surat_masuk_id
                     AND sm.deleted_at IS NULL
                )
              RETURNING id`
          : `UPDATE disposisi
                SET status = 'menunggu', completed_at = NULL
              WHERE id = $1
                AND EXISTS (
                  SELECT 1 FROM surat_masuk sm
                   WHERE sm.id = disposisi.surat_masuk_id
                     AND sm.deleted_at IS NULL
                )
              RETURNING id`;

      const updated = await query<{ id: string }>(sql, [id.value]);
      if ((updated.rowCount ?? 0) === 0) {
        res.status(404).json({ error: DISP_NOT_FOUND });
        return;
      }

      const row = await selectById(id.value);
      if (!row) {
        res.status(404).json({ error: DISP_NOT_FOUND });
        return;
      }

      // UPDATE sudah commit → aman dicatat sebagai audit SEBELUM respons.
      // details hanya memuat status BARU (perubahan bisa direkonstruksi dari
      // riwayat baris audit) — isi instruksi/catatan disposisi tidak disalin.
      await recordBusinessAudit(req, {
        action: 'disposisi.status_update',
        entityType: 'disposisi',
        entityId: id.value,
        description: `Status disposisi diperbarui menjadi '${row.status}'.`,
        details: { status: row.status },
      });
      res.status(200).json({ data: toJson(row) });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);
