import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { QueryResultRow } from 'pg';
import { DatabaseNotConfiguredError, query } from '../db';
import { requireAuth } from '../middleware/requireAuth';
import { requireRole } from '../middleware/requireRole';
import { parseAuditLogListQuery, type AuditLogListQuery } from '../audit/validation';

/**
 * API baca log audit (Phase 2H-4).
 *
 *   GET /api/audit-logs — daftar log + pagination + filter inti (ADMIN SAJA)
 *     query : page, limit, action, outcome, actor, dari, sampai
 *     balas : { data: [...], pagination: { page, limit, total, totalPages } }
 *
 * Kebijakan (disetujui pada perencanaan 2H-4):
 * - Akses HANYA admin (prinsip least-privilege: log memuat ip_address dan
 *   user_agent pelaku — kebutuhan administratif/forensik). Petugas & pimpinan
 *   → 403 dengan pesan umum ROLE_DENIED (tanpa daftar role internal).
 * - Endpoint BACA memakai requireRole biasa, BUKAN requireRoleAudited:
 *   mengikuti kebijakan Phase 2H-3 — penolakan pada endpoint baca tidak
 *   dicatat agar volume audit_logs tetap wajar (tidak bisa dipakai banjir).
 * - Membaca log TIDAK PERNAH menulis baris audit baru.
 * - Tabel audit_logs hanya berisi metadata yang memang dibuat untuk jejak
 *   audit (lihat audit/audit.ts): TIDAK PERNAH password, hash, cookie,
 *   session, maupun isi dokumen — sehingga kolom apapun aman dikembalikan.
 *
 * Prinsip keamanan (ikuti pola routes lain):
 * - Semua nilai query divalidasi di audit/validation.ts SEBELUM menyentuh SQL.
 * - Semua nilai masuk lewat parameterized query ($1..$n); teks SQL yang
 *   dinamis HANYA placeholder buatan kode + kondisi WHERE konstan.
 * - Urutan selalu created_at DESC, id DESC (deterministik, memakai index
 *   idx_audit_logs_created_at) — TIDAK ada parameter sort dari client.
 */

export const auditLogsRouter = Router();

/** 13 kolom audit_logs (001 + 006). ip_address memakai host() agar hanya
 *  alamat polos (tanpa /32|/128) — konsisten dengan representasi inet di
 *  node-postgres dan lebih bersih untuk ditampilkan di UI. */
const SELECT_COLUMNS = `
    id, user_id, action, entity_type, entity_id, description,
    host(ip_address) AS ip_address, user_agent,
    created_at, actor_username, actor_role, outcome, details`;

interface AuditLogRow extends QueryResultRow {
  id: string;
  user_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: Date;
  actor_username: string | null;
  actor_role: string | null;
  outcome: string;
  details: unknown | null;
}

/** Bentuk respons JSON per baris — persis 13 kolom, tanpa turunan. */
function toJson(row: AuditLogRow) {
  return {
    id: Number(row.id),
    user_id: row.user_id === null ? null : Number(row.user_id),
    action: row.action,
    entity_type: row.entity_type,
    entity_id: row.entity_id === null ? null : Number(row.entity_id),
    description: row.description,
    ip_address: row.ip_address,
    user_agent: row.user_agent,
    created_at: row.created_at,
    actor_username: row.actor_username,
    actor_role: row.actor_role,
    outcome: row.outcome,
    details: row.details ?? null,
  };
}

/** Error tak terduga: 503 bila database belum dikonfigurasi, selain itu 500 generik. */
function respondError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof DatabaseNotConfiguredError) {
    res.status(503).json({ error: 'Database belum dikonfigurasi di server.' });
    return;
  }
  next(err);
}

/**
 * Bangun klausa WHERE untuk list audit.
 * Hanya placeholder $n buatan kode + kondisi konstan yang masuk teks SQL —
 * semua nilai user dikirim terpisah lewat `params`.
 *
 * Rentang hari pada created_at (timestamptz):
 *   dari   → created_at >= dari::date            (tengah malam, tz sesi)
 *   sampai → created_at <  (sampai::date + 1)    (inklusif sepanjang hari)
 */
function buildWhere(filters: AuditLogListQuery): { where: string; params: unknown[] } {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.action) {
    params.push(filters.action);
    conditions.push(`action = $${params.length}`);
  }
  if (filters.outcome) {
    params.push(filters.outcome);
    conditions.push(`outcome = $${params.length}`);
  }
  if (filters.actor) {
    params.push(filters.actor);
    conditions.push(`actor_username = $${params.length}`);
  }
  if (filters.dari) {
    params.push(filters.dari);
    conditions.push(`created_at >= $${params.length}::date`);
  }
  if (filters.sampai) {
    params.push(filters.sampai);
    conditions.push(`created_at < ($${params.length}::date + 1)`);
  }

  return {
    where: conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

/**
 * GET /api/audit-logs
 * Wajib login; HANYA admin. Pagination server-side (page=1, limit=20,
 * maks 100) dan sorting deterministik (created_at DESC, id DESC).
 */
auditLogsRouter.get(
  '/audit-logs',
  requireAuth,
  requireRole('admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = parseAuditLogListQuery(
        new URL(req.originalUrl, 'http://localhost').searchParams,
      );
      if (parsed.ok === false) {
        res.status(400).json({ error: parsed.message });
        return;
      }
      const filters = parsed.value;
      const { where, params } = buildWhere(filters);

      const listSql = `
        SELECT ${SELECT_COLUMNS}
        FROM audit_logs
        ${where}
        ORDER BY created_at DESC, id DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
      const countSql = `SELECT count(*)::int AS total FROM audit_logs${where}`;

      const [list, count] = await Promise.all([
        query<AuditLogRow>(listSql, [...params, filters.limit, filters.offset]),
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
