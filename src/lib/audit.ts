/**
 * Helper API audit log (Phase 2H-5) — konsumen GET /api/audit-logs (2H-4).
 *
 * Endpoint HANYA untuk admin (role dari sesi server-side). Membaca log
 * TIDAK PERNAH menulis baris audit baru (kebijakan backend 2H-3).
 *
 * `buildAuditLogQuery` adalah SATU-satunya tempat menyusun query string —
 * dipakai halaman Audit Log maupun suite uji, sehingga query yang diuji
 * selalu identik dengan yang dikirim UI.
 */
import { apiFetch } from './api';
import type { AuditLogListResponse, AuditOutcome } from '../types';

/** Default & maksimum mengikuti backend (page=1, limit=20, maks 100). */
export const AUDIT_PAGE_SIZE = 20;

/**
 * Vocabulary aksi audit — HARUS sama dengan `AuditAction` di
 * server/src/audit/audit.ts (12 aksi; diverifikasi suite uji 2H-5).
 */
export const AUDIT_ACTION_OPTIONS = [
  'login',
  'logout',
  'surat_masuk.create',
  'surat_masuk.update',
  'surat_masuk.delete',
  'surat_keluar.create',
  'surat_keluar.update',
  'surat_keluar.delete',
  'document.upload',
  'document.delete',
  'disposisi.create',
  'disposisi.status_update',
] as const;

/** Label outcome non-warna untuk badge di tabel (teks selalu ditampilkan). */
export const AUDIT_OUTCOME_LABELS: Record<AuditOutcome, string> = {
  success: 'Berhasil',
  failure: 'Gagal',
  denied: 'Ditolak',
};

/** Filter form Audit Log — string kosong = tanpa filter. */
export interface AuditLogFilters {
  action: string;
  outcome: string;
  actor: string;
  dari: string; // YYYY-MM-DD
  sampai: string; // YYYY-MM-DD
}

export const EMPTY_AUDIT_FILTERS: AuditLogFilters = {
  action: '',
  outcome: '',
  actor: '',
  dari: '',
  sampai: '',
};

export function isEmptyAuditFilters(f: AuditLogFilters): boolean {
  return !f.action && !f.outcome && !f.actor.trim() && !f.dari && !f.sampai;
}

/**
 * Susun query string GET /api/audit-logs persis kontrak backend:
 * page, limit, action, outcome, actor, dari, sampai. Nilai kosong/di-whitespace
 * tidak dikirim; hasil selalu memuat page & limit (pagination server-side).
 */
export function buildAuditLogQuery(
  filters: AuditLogFilters,
  page: number,
  limit: number = AUDIT_PAGE_SIZE,
): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (filters.action) params.set('action', filters.action);
  if (filters.outcome) params.set('outcome', filters.outcome);
  const actor = filters.actor.trim();
  if (actor) params.set('actor', actor);
  if (filters.dari) params.set('dari', filters.dari);
  if (filters.sampai) params.set('sampai', filters.sampai);
  return params.toString();
}

/**
 * Ambil daftar log audit (admin saja). Melempar ApiError berpesan aman
 * dari apiFetch (401 sesi berakhir, 403 akses ditolak, 400 filter tak sah).
 */
export function fetchAuditLogs(
  filters: AuditLogFilters,
  page: number,
  limit: number = AUDIT_PAGE_SIZE,
): Promise<AuditLogListResponse> {
  return apiFetch<AuditLogListResponse>(`/audit-logs?${buildAuditLogQuery(filters, page, limit)}`);
}
