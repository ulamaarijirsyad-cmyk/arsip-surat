import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { isRoleName, type RoleName } from '../auth/roles';
import { recordAudit, type AuditAction } from '../audit/audit';

/**
 * requireRole(...allowedRoles) — authorization berbasis role (Phase 2C-3).
 *
 * Pemakaian (wajib setelah requireAuth):
 *
 *   router.get('/contoh', requireAuth, requireRole('admin'), handler);
 *   router.get('/contoh', requireAuth, requireRole('admin', 'pimpinan'), handler);
 *
 * Pemisahan tanggung jawab:
 *   requireAuth      → SIAPA user? (session → database → user aktif)
 *   requireRole(...) → bolehkah user itu melakukan tindakan ini?
 *
 * Aturan:
 * - Default DENY: tanpa authUser → 401; role tak dikenal / tak diizinkan → 403.
 * - Role dibaca dari `req.authUser` yang diisi requireAuth dari DATABASE.
 *   Role dari body/query/header/cookie buatan/localStorage TIDAK PERNAH dibaca.
 * - Perbandingan berdasarkan NAME, bukan ID.
 * - Pesan error umum, tanpa daftar role internal / detail database.
 *
 * Policy Phase 2C-3, disederhanakan Phase 2H-6 (dua role efektif):
 *   admin    → akses operasional penuh (tulis) + Audit Log
 *   pimpinan → akses baca/monitoring (tanpa tulis)
 *   petugas  → legacy: dicatat di database, TIDAK lagi disebut di daftar
 *              izin tulis mana pun; tetap lolos izin baca agar akun lama
 *              tidak kehilangan akses total (transisi aman, read-only).
 */
export function requireRole(...allowedRoles: RoleName[]): RequestHandler {
  return requireRoleImpl(undefined, allowedRoles);
}

/**
 * Penolakan RBAC yang ikut dicatat ke audit_logs (Phase 2H-3).
 *
 * Perilaku (401/403, pesan, aturan role) PERSIS SAMA dengan requireRole —
 * satu-satunya perbedaan: bila user terautentikasi ditolak (403), satu baris
 * audit outcome='denied' ditulis best-effort SEBELUM respons dikirim.
 *
 * Request ANONIM tidak pernah menghasilkan baris audit: mereka berhenti di
 * requireAuth (401) sebelum mencapai middleware ini, sehingga endpoint ini
 * tidak bisa dipakai membanjiri audit_logs dari luar.
 *
 * Hanya dipasang pada endpoint MUTASI (tulis) — penolakan pada endpoint baca
 * tidak dicatat agar volume audit tetap wajar.
 *
 * @param auditContext aksi + jenis entitas yang dicatat saat penolakan.
 */
export function requireRoleAudited(
  auditContext: { action: AuditAction; entityType: string },
  ...allowedRoles: RoleName[]
): RequestHandler {
  return requireRoleImpl(auditContext, allowedRoles);
}

/** Pesan penolakan — TIDAK BOLEH diubah (dijaga tes RBAC & audit). */
const ROLE_DENIED_MESSAGE = 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';

function requireRoleImpl(
  auditContext: { action: AuditAction; entityType: string } | undefined,
  allowedRoles: RoleName[],
): RequestHandler {
  if (allowedRoles.length === 0) {
    // Kesalahan programming: gagalkan saat startup, jangan membuat
    // middleware yang diam-diam menolak semua orang.
    throw new Error('requireRole() membutuhkan minimal satu role.');
  }

  // Disalin ke readonly string[] agar aman dibandingkan dengan role
  // dari database yang bertipe string (bisa berisi role tak dikenal).
  const allowed: readonly string[] = allowedRoles;

  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.authUser;

      // Belum login / requireAuth tidak dipasang → 401 (bukan 403).
      if (!user) {
        res.status(401).json({ error: 'Belum login.' });
        return;
      }

      // Role tak dikenal di database ATAU tidak termasuk yang diizinkan → 403.
      if (!isRoleName(user.role) || !allowed.includes(user.role)) {
        if (auditContext) {
          // Audit best-effort SEBELUM respons. recordAudit tidak pernah
          // melempar dan .finally menjamin respons 403 tetap terkirim
          // walau penulisan audit gagal.
          void recordAudit(req, {
            action: auditContext.action,
            outcome: 'denied',
            userId: user.id,
            actorUsername: user.username,
            actorRole: user.role,
            entityType: auditContext.entityType,
            entityId: parseEntityIdFromParams(req),
            description: 'Akses ditolak oleh RBAC.',
            details: { method: req.method },
          }).finally(() => {
            res.status(403).json({ error: ROLE_DENIED_MESSAGE });
          });
          return;
        }
        res.status(403).json({ error: ROLE_DENIED_MESSAGE });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * entity_id dari param route `:id` bila berupa bilangan bulat positif
 * (untuk konteks audit penolakan). Mengembalikan null bila tidak ada /
 * tidak valid — tidak pernah melempar.
 */
function parseEntityIdFromParams(req: Request): number | null {
  const raw = req.params.id;
  if (typeof raw !== 'string' || !/^[0-9]{1,18}$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
