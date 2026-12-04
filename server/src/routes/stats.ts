import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { DatabaseNotConfiguredError, query } from '../db';
import { requireAuth } from '../middleware/requireAuth';
import { requireRole } from '../middleware/requireRole';

/**
 * API statistik ringkas (Phase 2H-7) — konsumen dashboard Pemimpin.
 *
 *   GET /api/stats/summary — agregat global (admin & pimpinan)
 *     balas : { data: {
 *       surat_masuk         : int   — surat masuk aktif
 *       surat_keluar        : int   — surat keluar aktif
 *       status_tte          : { manual, elektronik, belum } — per token
 *       disposisi_menunggu  : int   — disposisi status 'menunggu' dengan
 *                                     induk surat_masuk masih aktif
 *     } }
 *
 * Kebijakan akses (keputusan 2H-7):
 * - Wajib login + requireRole('admin', 'pimpinan'): dashboard pengawasan.
 *   Petugas (legacy read-only) TIDAK berwenang → 403 ROLE_DENIED umum.
 * - Endpoint baca memakai requireRole biasa (BUKAN requireRoleAudited):
 *   mengikuti kebijakan 2H-3 — penolakan baca tidak dicatat agar volume
 *   audit_logs tetap wajar; membaca statistik tidak menulis baris audit.
 * - UI dashboard hanya dirender untuk pimpinan; admin tetap boleh memanggil
 *   endpoint ini (admin memiliki akses baca penuh). UI hiding ≠ keamanan —
 *   otorisasi sepenuhnya di middleware ini.
 *
 * Arti angka mengikuti skema sebenarnya:
 * - Baris aktif = deleted_at IS NULL (soft delete, konsisten dengan daftar).
 * - status_tte: vocabulary API = 'manual' | 'elektronik' | 'belum'
 *   (whitelist suratKeluar/validation.ts STATUS_TTE_VALUES). Nilai luar
 *   vocabulary (hanya mungkin bila disuntik langsung ke DB) dihitung ke
 *   total surat_keluar tetapi TIDAK muncul di rincian status_tte.
 * - disposisi 'menunggu' (CHECK 005: 'menunggu' | 'selesai') hanya dihitung
 *   bila surat induknya masih aktif — konsisten dengan tampilan daftar
 *   (disposisi surat terhapus tidak ditampilkan UI mana pun).
 *
 * Prinsip keamanan (ikuti pola routes lain):
 * - Tidak ada nilai masuk dari client sama sekali (agregat global) —
 *   seluruh teks SQL konstan, tanpa interpolasi maupun placeholder dinamis.
 * - Angka dikembalikan sebagai ::int (bukan string count(*)) sehingga
 *   kontrak JSON selalu number.
 */

export const statsRouter = Router();

/** Error tak terduga: 503 bila database belum dikonfigurasi, selain itu 500 generik. */
function respondError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof DatabaseNotConfiguredError) {
    res.status(503).json({ error: 'Database belum dikonfigurasi di server.' });
    return;
  }
  next(err);
}

/** Token status_tte yang dikenali — sama dengan STATUS_TTE_VALUES backend. */
const TOKENS_TTE = ['manual', 'elektronik', 'belum'] as const;
type TokenTte = (typeof TOKENS_TTE)[number];

function isTokenTte(value: string): value is TokenTte {
  return (TOKENS_TTE as readonly string[]).includes(value);
}

/**
 * GET /api/stats/summary
 * Wajib login; admin atau pimpinan. TANPA parameter apa pun — agregat
 * global seluruh data aktif.
 */
statsRouter.get(
  '/stats/summary',
  requireAuth,
  requireRole('admin', 'pimpinan'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const [masuk, keluar, tte, disposisi] = await Promise.all([
        query<{ n: number }>(
          'SELECT count(*)::int AS n FROM surat_masuk WHERE deleted_at IS NULL',
        ),
        query<{ n: number }>(
          'SELECT count(*)::int AS n FROM surat_keluar WHERE deleted_at IS NULL',
        ),
        query<{ status_tte: string; n: number }>(
          `SELECT status_tte, count(*)::int AS n
             FROM surat_keluar
            WHERE deleted_at IS NULL
            GROUP BY status_tte`,
        ),
        query<{ n: number }>(
          `SELECT count(*)::int AS n
             FROM disposisi d
             JOIN surat_masuk sm ON sm.id = d.surat_masuk_id
            WHERE d.status = 'menunggu' AND sm.deleted_at IS NULL`,
        ),
      ]);

      // Rincian TTE: hanya tiga token yang dikenali; nilai tak dikenal
      // (mustahil lewat API) tidak dirinci — lihat komentar header.
      const rincian: Record<TokenTte, number> = { manual: 0, elektronik: 0, belum: 0 };
      for (const row of tte.rows) {
        if (isTokenTte(row.status_tte)) rincian[row.status_tte] = row.n;
      }

      res.status(200).json({
        data: {
          surat_masuk: masuk.rows[0]?.n ?? 0,
          surat_keluar: keluar.rows[0]?.n ?? 0,
          status_tte: rincian,
          disposisi_menunggu: disposisi.rows[0]?.n ?? 0,
        },
      });
    } catch (err) {
      respondError(err, res, next);
    }
  },
);
