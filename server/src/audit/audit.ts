import type { Request } from 'express';
import { query } from '../db';

/**
 * Audit logging (Phase 2H-2: autentikasi).
 *
 * Dipakai untuk mencatat login berhasil, login gagal, dan logout ke tabel
 * `audit_logs` (kolom snapshot dari migration 006: actor_username,
 * actor_role, outcome, details).
 *
 * Prinsip yang dipegang:
 * - TIDAK PERNAH melempar error. Kegagalan penulisan audit hanya dicatat ke
 *   console sebagai ringkasan aman (kode + tipe error, tanpa nilai parameter)
 *   sehingga login/logout utama tetap sukses — audit bersifat best-effort
 *   terhadap alur bisnis, bukan sebaliknya.
 * - TIDAK PERNAH menerima atau menyimpan password, password_hash, cookie
 *   session, session token, atau kredensial apa pun. Kolom yang ditulis hanya
 *   identitas pelaku, aksi, hasil, ip, user-agent, dan detail non-rahasia.
 * - Identitas pelaku disimpan juga sebagai SNAPSHOT (actor_username /
 *   actor_role) agar jejak tetap terbaca walau baris user dihapus
 *   (FK user_id = ON DELETE SET NULL sejak migration 006).
 * - Semua SQL memakai parameterized query; tidak ada string yang
 *   digabung ke SQL.
 */

/** Vocabulary outcome — harus sama dengan CHECK ck_audit_logs_outcome (006). */
export type AuditOutcome = 'success' | 'failure' | 'denied';

/**
 * Jenis aksi yang dicatat.
 * - Phase 2H-2: `login`, `logout`.
 * - Phase 2H-3: aktivitas tulis bisnis dengan pola `domain.aksi`
 *   (dot-notation) agar mudah difilter lewat idx_audit_logs_action_created.
 *   Nama mengikuti operasi yang BENAR-BENAR ada di routes (surat masuk &
 *   keluar: create/update/delete [soft]; dokumen: upload/delete [soft];
 *   disposisi: create/status_update — tidak ada endpoint DELETE disposisi).
 */
export type AuditAction =
  | 'login'
  | 'logout'
  | 'surat_masuk.create'
  | 'surat_masuk.update'
  | 'surat_masuk.delete'
  | 'surat_keluar.create'
  | 'surat_keluar.update'
  | 'surat_keluar.delete'
  | 'document.upload'
  | 'document.delete'
  | 'disposisi.create'
  | 'disposisi.status_update';

export interface AuditEvent {
  action: AuditAction;
  outcome: AuditOutcome;
  /** Pelaku; null bila tidak dikenal / sudah dihapus. */
  userId?: number | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  /** Entitas yang disentuh. Untuk autentikasi: 'user' + id user target. */
  entityType?: string | null;
  entityId?: number | null;
  description?: string | null;
  /** Detail teknis non-rahasia (mis. alasan penolakan). Bukan kredensial. */
  details?: Record<string, unknown> | null;
}

const MAX_ACTOR_USERNAME_LENGTH = 50; // = varchar(50)
const MAX_USER_AGENT_LENGTH = 512;

/**
 * Ringkasan error AMAN untuk console: hanya kode SQL + tipe error.
 * Pesan error dan nilai parameter tidak dicetak (bisa memuat nilai kolom).
 */
function safeErrorSummary(err: unknown): string {
  const code = (err as { code?: unknown } | undefined)?.code;
  const name = err instanceof Error ? err.name : 'UnknownError';
  return `code: ${typeof code === 'string' ? code : 'unknown'}, tipe: ${name}`;
}

function isIpv4(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

/**
 * Cek struktural IPv6 (termasuk bentuk IPv4-mapped seperti ::ffff:127.0.0.1).
 * Sengaja konservatif: nilai yang diragukan menghasilkan false → disimpan
 * NULL, daripada membuat INSERT gagal dengan error inet 22P02.
 */
function looksLikeIpv6(value: string): boolean {
  if (!value.includes(':')) return false;
  if (!/^[0-9a-fA-F:.]+$/.test(value)) return false;
  if ((value.match(/::/g) ?? []).length > 1) return false; // maksimal satu '::'

  const parts = value.split('::');
  if (parts.length > 2) return false;

  const countGroups = (part: string): number => {
    if (part.length === 0) return 0;
    let total = 0;
    for (const group of part.split(':')) {
      if (group.length === 0) return -1; // '::' ganda di dalam bagian
      if (group.includes('.')) {
        if (!isIpv4(group)) return -1;
        total += 2; // ekor IPv4 = 2 grup IPv6
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return -1;
        total += 1;
      }
    }
    return total;
  };

  const head = countGroups(parts[0]);
  const tail = parts.length === 2 ? countGroups(parts[1]) : 0;
  if (head < 0 || tail < 0) return false;

  const total = head + tail;
  // Dengan '::' → total grup harus < 8; tanpa '::' → persis 8.
  return parts.length === 2 ? total <= 7 : total === 8;
}

/**
 * Menormalkan ip dari Express menjadi nilai yang aman untuk kolom `inet`.
 * Mengembalikan null bila tidak dikenal/tidak valid (audit tetap tersimpan).
 */
function normalizeIp(value: string | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 45) return null; // 45 = panjang maks IPv6
  if (isIpv4(trimmed)) return trimmed;
  if (looksLikeIpv6(trimmed)) return trimmed;
  return null;
}

/** Username pelaku: dipotong aman agar muat di varchar(50). */
function normalizeUsername(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length > MAX_ACTOR_USERNAME_LENGTH
    ? trimmed.slice(0, MAX_ACTOR_USERNAME_LENGTH)
    : trimmed;
}

/** User-agent: buang karakter kontrol, batasi panjang, null bila kosong. */
function readUserAgent(req: Request): string | null {
  const raw = req.get('user-agent');
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (cleaned.length === 0) return null;
  return cleaned.length > MAX_USER_AGENT_LENGTH
    ? cleaned.slice(0, MAX_USER_AGENT_LENGTH)
    : cleaned;
}

/**
 * Menulis satu baris audit log. SELALU resolve (tidak pernah melempar).
 *
 * Dipanggil dan di-await oleh pemanggil agar baris sudah ada di database
 * ketika respons dikirim (deterministik untuk tes), tetapi kegagalan di
 * dalamnya tidak memengaruhi respons sama sekali.
 */
export async function recordAudit(req: Request, event: AuditEvent): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs
         (user_id, action, entity_type, entity_id, description,
          ip_address, user_agent, actor_username, actor_role, outcome, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        typeof event.userId === 'number' ? event.userId : null,
        event.action,
        event.entityType ?? null,
        typeof event.entityId === 'number' ? event.entityId : null,
        event.description ?? null,
        normalizeIp(req.ip),
        readUserAgent(req),
        normalizeUsername(event.actorUsername),
        normalizeUsername(event.actorRole),
        event.outcome,
        event.details ?? null,
      ],
    );
  } catch (err) {
    // Best-effort: gagal menulis audit TIDAK boleh menggagalkan login/logout.
    console.error(
      `[audit] Gagal menulis audit log (action=${event.action}, outcome=${event.outcome}, ${safeErrorSummary(err)})`,
    );
  }
}

interface AuditActor {
  id: number;
  username: string;
  role: string;
}

/**
 * Mengambil identitas pelaku untuk logout dari session userId.
 * Sengaja TIDAK menyaring is_active: user non-aktif tetap ada barisnya,
 * sehingga snapshot-nya masih bisa diambil. Mengembalikan null bila user
 * sudah tidak ada (harus begitu — kalau tidak, INSERT audit bisa melanggar
 * FK user_id).
 */
async function loadLogoutActor(userId: number): Promise<AuditActor | null> {
  const result = await query<{ id: string; username: string; role_name: string }>(
    `SELECT u.id, u.username, r.name AS role_name
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { id: Number(row.id), username: row.username, role: row.role_name };
}

/**
 * Audit logout: snapshot identitas pelaku diambil best-effort.
 * Bila query identitas gagal (mis. database sedang bermasalah), baris audit
 * tetap ditulis tanpa snapshot dan tanpa user_id (aman terhadap FK),
 * lengkap dengan session_user_id di `details` agar jejak tetap telusur.
 */
export async function recordLogoutAudit(req: Request, sessionUserId: number): Promise<void> {
  let actor: AuditActor | null = null;
  try {
    actor = await loadLogoutActor(sessionUserId);
  } catch (err) {
    console.error(`[audit] Gagal mengambil identitas pelaku logout (${safeErrorSummary(err)})`);
  }

  await recordAudit(req, {
    action: 'logout',
    outcome: 'success',
    userId: actor?.id ?? null,
    actorUsername: actor?.username ?? null,
    actorRole: actor?.role ?? null,
    entityType: 'user',
    entityId: actor?.id ?? null,
    description: 'Logout berhasil.',
    details: actor ? null : { session_user_id: sessionUserId },
  });
}

/**
 * Metadata untuk satu peristiwa audit bisnis (Phase 2H-3).
 * `details` hanya berisi metadata minimum yang aman — TIDAK PERNAH
 * memuat password, token, session, isi dokumen, maupun body request mentah.
 */
export interface BusinessAuditEvent {
  action: AuditAction;
  entityType: string;
  entityId: number | null;
  description: string;
  details?: Record<string, unknown> | null;
}

/**
 * Mencatat audit aktivitas TULIS bisnis yang BERHASIL (Phase 2H-3).
 *
 * Identitas pelaku diambil dari `req.authUser` — konteks autentikasi server
 * yang diisi requireAuth dari DATABASE (bukan dari body/query/header client).
 *
 * Dipanggil SETELAH statement bisnis berhasil (INSERT/UPDATE commit) dan
 * SEBELUM respons dikirim, sehingga baris audit selalu ada bila operasi
 * dilaporkan sukses ke klien. outcome selalu 'success' — pemanggil hanya
 * boleh memanggilnya untuk keberhasilan; penolakan RBAC dicatat lewat
 * requireRoleAudited (outcome 'denied').
 *
 * Seperti recordAudit, fungsi ini SELALU resolve (tidak pernah melempar),
 * sehingga kegagalan menulis audit tidak membatalkan operasi bisnis.
 */
export async function recordBusinessAudit(req: Request, event: BusinessAuditEvent): Promise<void> {
  const actor = req.authUser;
  await recordAudit(req, {
    action: event.action,
    outcome: 'success',
    userId: actor?.id ?? null,
    actorUsername: actor?.username ?? null,
    actorRole: actor?.role ?? null,
    entityType: event.entityType,
    entityId: event.entityId,
    description: event.description,
    details: event.details ?? null,
  });
}
