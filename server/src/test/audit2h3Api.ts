import { requireTestDatabase } from './testDbGuard';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { recordBusinessAudit, type AuditAction } from '../audit/audit';
import { hashPassword } from '../auth/password';
import { closePool, getPool } from '../db/pool';

/**
 * Integration/API test Phase 2H-3: Audit Logging Aktivitas Bisnis — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   1. Start server (kode Phase 2H-3 sudah termuat) — default port 3001,
 *      opsi: AUDIT_TEST_BASE_URL (default http://127.0.0.1:3001).
 *   2. npm run test:audit-2h3
 *
 * PERINGATAN rate limit: suite ini hanya memakai 3 POST /api/auth/login
 * (admin sebagai penulis, petugas sebagai aktor baca/penolakan, pimpinan
 * sebagai pemohon yang ditolak) — jauh di bawah limit server
 * 10 / 900 detik / IP. Bila digabung dengan suite lain
 * pada proses server yang sama, jalankan bergiliran agar tidak kena 429.
 *
 * Cakupan (sesuai tugas 2H-3):
 *   - setiap operasi TULIS yang berhasil mencatat audit dengan action &
 *     entity ID yang tepat: surat_masuk.create/update/delete,
 *     surat_keluar.create/update/delete, document.upload/delete,
 *     disposisi.create, disposisi.status_update
 *   - actor_username/actor_role diambil dari konteks autentikasi server
 *     (req.authUser), outcome sesuai ck_audit_logs_outcome, ip & user-agent
 *     terisi, details hanya metadata minimum yang aman (allowlist kunci)
 *   - operasi GAGAL (body 400, id tak ada 404, hapus ganda) TIDAK
 *     menghasilkan audit sukses yang menyesatkan
 *   - penolakan RBAC (403) tercatat outcome='denied' dengan pesan & hak akses
 *     yang TIDAK berubah; request ANONIM tetap 401 tanpa baris audit
 *   - Phase 2H-6 (dua role): penulis seluruh operasi tulis adalah fixture
 *     ADMIN; petugas tetap dipakai untuk bukti login snapshot + penolakan
 *     tulisnya sendiri (403 teraudit)
 *   - kerahasiaan: password, nilai cookie session, dan ISI DOKUMEN tidak ada
 *     di satu pun baris audit milik tes
 *   - kegagalan penulisan audit tidak membatalkan operasi (uji unit:
 *     INSERT ditolak database → recordBusinessAudit tetap resolve)
 *   - data milik pengguna lain utuh: snapshot users/roles/surat_masuk/
 *     surat_keluar/documents/disposisi dibandingkan sebelum & sesudah tes
 *
 * Phase 2H-3A (verifikasi middleware audit RBAC):
 *   - tepat SATU baris denied per penolakan (deteksi middleware ganda/duplikat)
 *   - aktor denied berasal dari req.authUser (user_id = id fixture)
 *   - pesan 403 identik di semua endpoint mutasi
 *   - anonim → 401 tanpa baris denied apa pun (total tabel tidak berubah)
 *   - pembanding middleware NON-audited (requireRole): jalur 200 & 403 tetap
 *     perilaku lamanya TANPA menulis audit (J17 butuh RBAC_TEST_ROUTES=true;
 *     otomatis SKIP bila route test tidak aktif)
 *
 * Fixture memakai prefix 'audit-2h3-tmp-' pada username, nomor_surat, dan
 * nama file — HANYA baris ber-prefix itu (dan id > baseline) yang disentuh
 * oleh cleanup. Tidak ada cleanup global. Password tidak pernah dicetak.
 */

const BASE = process.env.AUDIT_TEST_BASE_URL ?? 'http://127.0.0.1:3001';
const PREFIX = 'audit-2h3-tmp-';
const PETUGAS = { username: 'audit-2h3-tmp-petugas', role: 'petugas' } as const;
const PIMPINAN = { username: 'audit-2h3-tmp-pimpinan', role: 'pimpinan' } as const;
// Penulis operasi tulis (2H-6: tulis hanya admin) — prefix sama agar
// seluruh baris audit-nya terjangkau cakupan cleanup suite ini.
const ADMIN_FIXTURE = { username: 'audit-2h3-tmp-admin', role: 'admin' } as const;
const TEST_AGENT = 'SI-ARSIP-Audit2H3Test/1.0';
const CONTENT_MARKER = 'RAHASIA-2H3-KONTEN-DOKUMEN';
const STORAGE_DIR = process.env.STORAGE_DIR ?? '';

const SAFE_403 = 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';

const VALID_OUTCOMES = ['success', 'failure', 'denied'];
const FORBIDDEN_DETAIL_KEYS = ['password', 'password_hash', 'cookie', 'token', 'session', 'sid', 'secret'];
/** Allowlist kunci details — kunci lain di luar daftar dianggap bocor. */
const ALLOWED_DETAIL_KEYS = [
  'nomor_surat', 'soft_delete', 'original_filename', 'mime_type', 'file_size',
  'surat_masuk_id', 'surat_keluar_id', 'status', 'method', 'reason', 'session_user_id',
];
const BUSINESS_ACTIONS = [
  'surat_masuk.create', 'surat_masuk.update', 'surat_masuk.delete',
  'surat_keluar.create', 'surat_keluar.update', 'surat_keluar.delete',
  'document.upload', 'document.delete',
  'disposisi.create', 'disposisi.status_update',
];

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
}

// ---------------------------------------------------------------------------
// Helper HTTP
// ---------------------------------------------------------------------------

interface ApiResult {
  status: number;
  headers: Headers;
  raw: string;
  body: unknown;
}

interface CallOptions {
  cookie?: string;
  method?: string;
  payload?: unknown;
  formData?: FormData;
  headers?: Record<string, string>;
}

async function callApi(pathname: string, options: CallOptions = {}): Promise<ApiResult> {
  // user-agent dikirim eksplisit agar baris audit bisa diverifikasi deterministik.
  const headers: Record<string, string> = { 'user-agent': TEST_AGENT, ...(options.headers ?? {}) };
  if (options.cookie) headers.cookie = options.cookie;
  const method = options.method ?? 'GET';
  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData; // content-type multipart dibuat fetch (boundary acak)
  } else if (options.payload !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.payload);
  }

  const res = await fetch(`${BASE}${pathname}`, { method, headers, body });
  const raw = await res.text();
  let parsed: unknown = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // biarkan sebagai teks bila bukan JSON
  }
  return { status: res.status, headers: res.headers, raw, body: parsed };
}

/** Cookie session dari Set-Cookie. Nilainya TIDAK pernah dicetak. */
function sessionCookie(res: ApiResult): string | null {
  const match = /siarsip\.sid=([^;]+)/.exec(res.headers.get('set-cookie') ?? '');
  return match ? `siarsip.sid=${match[1]}` : null;
}

function obj(body: unknown): Record<string, unknown> {
  return (body ?? {}) as Record<string, unknown>;
}

/** id dari envelope { data: { id } } — dipakai untuk menyusun query audit. */
function dataId(res: ApiResult): number {
  const value = Number(obj(obj(res.body).data).id);
  return Number.isSafeInteger(value) ? value : Number.NaN;
}

async function login(username: string, password: string): Promise<{ cookie: string | null; status: number }> {
  const res = await callApi('/api/auth/login', { method: 'POST', payload: { username, password } });
  return { cookie: sessionCookie(res), status: res.status };
}

// ---------------------------------------------------------------------------
// Helper database (hanya membaca, kecuali cleanup fixture milik tes sendiri)
// ---------------------------------------------------------------------------

interface AuditRow {
  id: string;
  user_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  ip_address: string | null;
  user_agent: string | null;
  actor_username: string | null;
  actor_role: string | null;
  outcome: string;
  details: Record<string, unknown> | null;
  created_at: Date;
}

interface Snapshot {
  counts: Record<string, number>;
  rows: Record<string, string>;
}

let auditAtStart = 0;
let baseline: Snapshot | null = null;
let petugasId = '';
let pimpinanId = '';
let adminFixtureId = '';
let petugasPassword = '';
let pimpinanPassword = '';
let adminFixturePassword = '';
let cookiePetugas: string | null = null;
let cookiePimpinan: string | null = null;
let cookieAdminFixture: string | null = null;

/** Baris audit MILIK suite ini (id di atas baseline + prefix fixture).
 *  Pemanggil menulis klausa `where` dengan penomoran $1..$n; dua parameter
 *  cakupan (id minimum & prefix) ditempatkan SESUDAH itu agar tidak bentrok. */
async function findOwnAudit(where: string, params: readonly unknown[] = []): Promise<AuditRow | undefined> {
  const result = await getPool().query<AuditRow>(
    `SELECT * FROM audit_logs
      WHERE ${where}
        AND id > $${params.length + 1}
        AND actor_username LIKE $${params.length + 2}
      ORDER BY id DESC LIMIT 1`,
    [...params, auditAtStart, `${PREFIX}%`],
  );
  return result.rows[0];
}

async function countOwnAudit(where = 'TRUE', params: readonly unknown[] = []): Promise<number> {
  const result = await getPool().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_logs
      WHERE ${where}
        AND id > $${params.length + 1}
        AND actor_username LIKE $${params.length + 2}`,
    [...params, auditAtStart, `${PREFIX}%`],
  );
  return Number(result.rows[0]?.n ?? -1);
}

async function countOwnSuccess(action: string): Promise<number> {
  return countOwnAudit(`action = $1 AND outcome = 'success'`, [action]);
}

/** Total baris audit di TABEL (semua aktor, tanpa filter prefix). */
async function countAllAudit(): Promise<number> {
  const result = await getPool().query<{ n: number }>('SELECT count(*)::int AS n FROM audit_logs');
  return Number(result.rows[0]?.n ?? -1);
}

/**
 * Baris outcome='denied' sejak baseline untuk SEMUA aktor (termasuk
 * actor_username NULL) — mendeteksi baris denied yang salah aktor sekalipun.
 */
async function countDeniedSinceBaseline(): Promise<number> {
  const result = await getPool().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_logs WHERE id > $1 AND outcome = 'denied'`,
    [auditAtStart],
  );
  return Number(result.rows[0]?.n ?? -1);
}

function matches(row: AuditRow | undefined, fields: Record<string, unknown>): boolean {
  if (!row) return false;
  return Object.entries(fields).every(
    ([key, value]) => (row as unknown as Record<string, unknown>)[key] === value,
  );
}

function short(row: AuditRow | undefined): string {
  if (!row) return 'tidak ada';
  return `id=${row.id} entity=${row.entity_type}/${row.entity_id} actor=${row.actor_username} outcome=${row.outcome}`;
}

function detailText(row: AuditRow | undefined, key: string): string {
  const value = row?.details?.[key];
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  if (typeof value === 'boolean') return String(value);
  return '';
}

/** Snapshot data bisnis + user — dibandingkan sebelum & sesudah tes. */
async function snapshotData(): Promise<Snapshot> {
  const pool = getPool();
  const counts = (
    await pool.query<Record<string, number>>(
      `SELECT (SELECT count(*)::int FROM users) AS users,
              (SELECT count(*)::int FROM roles) AS roles,
              (SELECT count(*)::int FROM surat_masuk) AS surat_masuk,
              (SELECT count(*)::int FROM surat_keluar) AS surat_keluar,
              (SELECT count(*)::int FROM documents) AS documents,
              (SELECT count(*)::int FROM disposisi) AS disposisi,
              (SELECT count(*)::int FROM schema_migrations) AS migrasi`,
    )
  ).rows[0];

  const users = await pool.query('SELECT id, username, role_id, is_active FROM users ORDER BY id');
  const suratMasuk = await pool.query(
    'SELECT id, nomor_surat, tanggal_surat, asal_instansi, perihal, deleted_at FROM surat_masuk ORDER BY id',
  );
  const suratKeluar = await pool.query(
    'SELECT id, nomor_surat, tanggal_surat, tujuan_instansi, deleted_at FROM surat_keluar ORDER BY id',
  );
  const documents = await pool.query(
    'SELECT id, surat_masuk_id, surat_keluar_id, original_filename, stored_filename, file_size, uploaded_by, deleted_at FROM documents ORDER BY id',
  );
  const disposisi = await pool.query(
    'SELECT id, surat_masuk_id, from_user_id, to_user_id, kepada_teks, instruksi, catatan, status, completed_at FROM disposisi ORDER BY id',
  );

  return {
    counts,
    rows: {
      users: JSON.stringify(users.rows),
      suratMasuk: JSON.stringify(suratMasuk.rows),
      suratKeluar: JSON.stringify(suratKeluar.rows),
      documents: JSON.stringify(documents.rows),
      disposisi: JSON.stringify(disposisi.rows),
    },
  };
}

/**
 * Hapus HANYA sisa fixture run sebelumnya yang ber-prefix suite ini (pasti
 * milik tes) dengan urutan FK: anak dulu, lalu orang tua. Bukan cleanup global.
 */
async function precleanOwnFixtures(): Promise<void> {
  const pool = getPool();
  const docs = await pool.query<{ stored_filename: string }>(
    'SELECT stored_filename FROM documents WHERE original_filename LIKE $1',
    [`${PREFIX}%`],
  );
  if (STORAGE_DIR !== '' && existsSync(STORAGE_DIR)) {
    for (const row of docs.rows) {
      try {
        unlinkSync(join(STORAGE_DIR, row.stored_filename));
      } catch {
        // file mungkin sudah tidak ada — bukan kesalahan
      }
    }
  }
  await pool.query('DELETE FROM documents WHERE original_filename LIKE $1', [`${PREFIX}%`]);
  await pool.query(
    'DELETE FROM disposisi WHERE surat_masuk_id IN (SELECT id FROM surat_masuk WHERE nomor_surat LIKE $1)',
    [`${PREFIX}%`],
  );
  await pool.query('DELETE FROM surat_masuk WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
  await pool.query('DELETE FROM surat_keluar WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
  await pool.query('DELETE FROM audit_logs WHERE actor_username LIKE $1', [`${PREFIX}%`]);
  await pool.query('DELETE FROM users WHERE username LIKE $1', [`${PREFIX}%`]);
}

async function createFixtureUser(username: string, role: string, fullName: string): Promise<string> {
  const password = randomBytes(18).toString('base64url');
  const passwordHash = await hashPassword(password);
  const result = await getPool().query(
    `INSERT INTO users (role_id, username, password_hash, full_name, is_active)
     SELECT id, $1, $2, $3, TRUE FROM roles WHERE name = $4`,
    [username, passwordHash, fullName, role],
  );
  if (result.rowCount !== 1) throw new Error(`Gagal membuat fixture user "${username}".`);
  return password;
}

// ---------------------------------------------------------------------------
// Helper payload & file
// ---------------------------------------------------------------------------

function suratMasukBody(nomor: string): Record<string, unknown> {
  return {
    nomor_surat: nomor,
    tanggal_surat: '2026-10-10',
    tanggal_diterima: '2026-10-10',
    asal_instansi: 'Instansi Uji 2H-3',
    perihal: 'Uji audit log aktivitas bisnis',
    jenis_surat: 'Undangan',
    sifat_surat: 'Biasa',
    penandatangan: 'Petugas Uji',
    keterangan: 'fixture sementara',
  };
}

function suratKeluarBody(nomor: string): Record<string, unknown> {
  return {
    nomor_surat: nomor,
    tanggal_surat: '2026-10-10',
    tanggal_kirim: '2026-10-10',
    tujuan_instansi: 'Instansi Tujuan Uji',
    perihal: 'Uji audit log surat keluar',
    jenis_surat: 'Undangan',
    sifat_surat: 'Biasa',
    penandatangan: 'Petugas Uji',
    status_tte: 'belum',
    keterangan: 'fixture sementara',
  };
}

/** PDF minimal berisi penanda konten — penanda ini wajib tidak bocor ke audit. */
function pdfBytes(marker: string): Buffer {
  return Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n%%EOF\n${marker}\n`, 'latin1');
}

async function uploadDocument(
  cookie: string,
  kind: 'masuk' | 'keluar',
  suratId: number,
  filename: string,
  bytes: Buffer,
): Promise<ApiResult> {
  const fd = new FormData();
  fd.append('file', new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), filename);
  return callApi(`/api/surat-${kind}/${suratId}/documents`, { method: 'POST', cookie, formData: fd });
}

/** Request tiruan untuk menguji recordBusinessAudit langsung dari tes. */
function fakeRequest(): Request {
  return {
    ip: '127.0.0.1',
    get: (name: string) => (name.toLowerCase() === 'user-agent' ? 'unit-test-agent' : undefined),
  } as unknown as Request;
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

async function runChecks(pool: Awaited<ReturnType<typeof getPool>>): Promise<void> {
  if (!baseline) throw new Error('Baseline belum terisi.');
  const cA = cookieAdminFixture;
  const cP = cookiePetugas;
  const cPin = cookiePimpinan;
  if (!cA || !cP || !cPin) throw new Error('Cookie login tidak tersedia.');

  // ---- B. Audit login ketiga aktor (bukti snapshot identitas) ----
  const auditLogin = await findOwnAudit(`action = 'login' AND outcome = 'success' AND actor_username = $1`, [PETUGAS.username]);
  check(
    'B1. audit: login ketiga aktor tercatat dengan snapshot role',
    matches(auditLogin, { action: 'login', outcome: 'success', actor_username: PETUGAS.username, actor_role: PETUGAS.role, user_id: petugasId })
      && (await countOwnAudit(`action = 'login' AND outcome = 'success'`)) === 3,
    short(auditLogin),
  );

  // ---- C. Surat Masuk: CREATE (penulis = fixture admin, 2H-6) ----
  const smCreate = await callApi('/api/surat-masuk', { method: 'POST', cookie: cA, payload: suratMasukBody(`${PREFIX}SM-001`) });
  const smId = dataId(smCreate);
  check('C1. POST /api/surat-masuk → 201 (perilaku lama utuh)', smCreate.status === 201 && Number.isSafeInteger(smId), `status=${smCreate.status}`);

  const auditSmCreate = await findOwnAudit(`action = 'surat_masuk.create' AND outcome = 'success' AND entity_id = $1`, [smId]);
  check('C2. audit: surat_masuk.create success + entity_id tepat', matches(auditSmCreate, { action: 'surat_masuk.create', outcome: 'success', entity_type: 'surat_masuk', entity_id: String(smId) }), short(auditSmCreate));
  check(
    'C3. audit: aktor dari konteks server (user_id, username, role snapshot)',
    matches(auditSmCreate, { user_id: adminFixtureId, actor_username: ADMIN_FIXTURE.username, actor_role: ADMIN_FIXTURE.role }),
    `user_id=${auditSmCreate?.user_id}, actor=${auditSmCreate?.actor_username}, role=${auditSmCreate?.actor_role}`,
  );
  check(
    'C4. audit: ip + user-agent terisi, details hanya metadata aman',
    (auditSmCreate?.ip_address ?? '') !== '' && auditSmCreate?.user_agent === TEST_AGENT && detailText(auditSmCreate, 'nomor_surat') === `${PREFIX}SM-001`,
    `ip=${auditSmCreate?.ip_address}, ua=${auditSmCreate?.user_agent}, nomor=${detailText(auditSmCreate, 'nomor_surat')}`,
  );

  // ---- D. Surat Masuk: UPDATE ----
  const smUpdate = await callApi(`/api/surat-masuk/${smId}`, {
    method: 'PUT',
    cookie: cA,
    payload: { ...suratMasukBody(`${PREFIX}SM-001`), perihal: 'Uji audit log — perihal diperbarui' },
  });
  check('D1. PUT /api/surat-masuk/:id → 200 (perilaku lama utuh)', smUpdate.status === 200, `status=${smUpdate.status}`);
  const auditSmUpdate = await findOwnAudit(`action = 'surat_masuk.update' AND outcome = 'success' AND entity_id = $1`, [smId]);
  check('D2. audit: surat_masuk.update success + entity_id tepat', matches(auditSmUpdate, { action: 'surat_masuk.update', outcome: 'success', entity_type: 'surat_masuk', entity_id: String(smId) }), short(auditSmUpdate));

  // ---- E. Surat Keluar: CREATE + UPDATE ----
  const skCreate = await callApi('/api/surat-keluar', { method: 'POST', cookie: cA, payload: suratKeluarBody(`${PREFIX}SK-001`) });
  const skId = dataId(skCreate);
  check('E1. POST /api/surat-keluar → 201 (perilaku lama utuh)', skCreate.status === 201 && Number.isSafeInteger(skId), `status=${skCreate.status}`);
  const auditSkCreate = await findOwnAudit(`action = 'surat_keluar.create' AND outcome = 'success' AND entity_id = $1`, [skId]);
  check('E2. audit: surat_keluar.create success + entity_id tepat', matches(auditSkCreate, { action: 'surat_keluar.create', outcome: 'success', entity_type: 'surat_keluar', entity_id: String(skId), actor_role: ADMIN_FIXTURE.role }), short(auditSkCreate));

  const skUpdate = await callApi(`/api/surat-keluar/${skId}`, {
    method: 'PUT',
    cookie: cA,
    payload: { ...suratKeluarBody(`${PREFIX}SK-001`), perihal: 'Uji audit log surat keluar — diperbarui' },
  });
  check('E3. PUT /api/surat-keluar/:id → 200 (perilaku lama utuh)', skUpdate.status === 200, `status=${skUpdate.status}`);
  const auditSkUpdate = await findOwnAudit(`action = 'surat_keluar.update' AND outcome = 'success' AND entity_id = $1`, [skId]);
  check('E4. audit: surat_keluar.update success + entity_id tepat', matches(auditSkUpdate, { action: 'surat_keluar.update', outcome: 'success', entity_type: 'surat_keluar', entity_id: String(skId) }), short(auditSkUpdate));

  // ---- F. Dokumen: UPLOAD (2 induk berbeda) ----
  const upMasuk = await uploadDocument(cA, 'masuk', smId, `${PREFIX}lampiran-masuk.pdf`, pdfBytes(`${CONTENT_MARKER}-MASUK`));
  const docId1 = dataId(upMasuk);
  check('F1. POST /api/surat-masuk/:id/documents → 201 (perilaku lama utuh)', upMasuk.status === 201 && Number.isSafeInteger(docId1), `status=${upMasuk.status}`);

  const auditUp1 = await findOwnAudit(`action = 'document.upload' AND outcome = 'success' AND entity_id = $1`, [docId1]);
  check('F2. audit: document.upload success, entity = id dokumen', matches(auditUp1, { action: 'document.upload', outcome: 'success', entity_type: 'document', entity_id: String(docId1), actor_role: ADMIN_FIXTURE.role }), short(auditUp1));
  check(
    'F3. audit: details upload = metadata aman (nama, mime, ukuran, induk) — tanpa isi file',
    detailText(auditUp1, 'original_filename') === `${PREFIX}lampiran-masuk.pdf`
      && detailText(auditUp1, 'mime_type') === 'application/pdf'
      && Number(detailText(auditUp1, 'file_size')) > 0
      && detailText(auditUp1, 'surat_masuk_id') === String(smId),
    `file=${detailText(auditUp1, 'original_filename')}, mime=${detailText(auditUp1, 'mime_type')}, ukuran=${detailText(auditUp1, 'file_size')}, induk=${detailText(auditUp1, 'surat_masuk_id')}`,
  );

  const upKeluar = await uploadDocument(cA, 'keluar', skId, `${PREFIX}lampiran-keluar.pdf`, pdfBytes(`${CONTENT_MARKER}-KELUAR`));
  const docId2 = dataId(upKeluar);
  check('F4. POST /api/surat-keluar/:id/documents → 201 (perilaku lama utuh)', upKeluar.status === 201 && Number.isSafeInteger(docId2), `status=${upKeluar.status}`);
  const auditUp2 = await findOwnAudit(`action = 'document.upload' AND outcome = 'success' AND entity_id = $1`, [docId2]);
  check(
    'F5. audit: upload keluar tercatat dengan induk surat_keluar',
    matches(auditUp2, { action: 'document.upload', outcome: 'success', entity_type: 'document', entity_id: String(docId2) })
      && detailText(auditUp2, 'surat_keluar_id') === String(skId),
    `${short(auditUp2)}, induk=${detailText(auditUp2, 'surat_keluar_id')}`,
  );
  check('F6. audit: total document.upload success = 2', (await countOwnSuccess('document.upload')) === 2, `jumlah=${await countOwnSuccess('document.upload')}`);

  // ---- G. Disposisi: CREATE + STATUS UPDATE ----
  const dispCreate = await callApi(`/api/surat-masuk/${smId}/disposisi`, {
    method: 'POST',
    cookie: cA,
    payload: { kepada: 'audit-2h3-tmp-pimpinan', instruksi: 'Uji audit log disposisi' },
  });
  const dispId = dataId(dispCreate);
  check('G1. POST /api/surat-masuk/:id/disposisi → 201 (perilaku lama utuh)', dispCreate.status === 201 && Number.isSafeInteger(dispId), `status=${dispCreate.status}`);
  const auditDispCreate = await findOwnAudit(`action = 'disposisi.create' AND outcome = 'success' AND entity_id = $1`, [dispId]);
  check(
    'G2. audit: disposisi.create success + induk di details',
    matches(auditDispCreate, { action: 'disposisi.create', outcome: 'success', entity_type: 'disposisi', entity_id: String(dispId) })
      && detailText(auditDispCreate, 'surat_masuk_id') === String(smId),
    `${short(auditDispCreate)}, induk=${detailText(auditDispCreate, 'surat_masuk_id')}`,
  );

  const statusSelesai = await callApi(`/api/disposisi/${dispId}/status`, { method: 'PUT', cookie: cA, payload: { status: 'selesai' } });
  check('G3. PUT /api/disposisi/:id/status (selesai) → 200 (perilaku lama utuh)', statusSelesai.status === 200, `status=${statusSelesai.status}`);
  const auditStatus1 = await findOwnAudit(`action = 'disposisi.status_update' AND outcome = 'success' AND details->>'status' = 'selesai'`);
  check(
    'G4. audit: status_update tercatat dengan status baru',
    matches(auditStatus1, { action: 'disposisi.status_update', outcome: 'success', entity_type: 'disposisi', entity_id: String(dispId) }),
    `${short(auditStatus1)}, status=${detailText(auditStatus1, 'status')}`,
  );

  const statusMenunggu = await callApi(`/api/disposisi/${dispId}/status`, { method: 'PUT', cookie: cA, payload: { status: 'menunggu' } });
  check('G5. PUT status kembali menunggu → 200 (perilaku lama utuh)', statusMenunggu.status === 200, `status=${statusMenunggu.status}`);
  check('G6. audit: total disposisi.status_update success = 2 (dua transisi)', (await countOwnSuccess('disposisi.status_update')) === 2, `jumlah=${await countOwnSuccess('disposisi.status_update')}`);

  // ---- H. Operasi GAGAL tidak menghasilkan audit sukses ----
  const badCreate = await callApi('/api/surat-masuk', { method: 'POST', cookie: cA, payload: {} });
  check('H1. POST body kosong → 400 (validasi lama tetap)', badCreate.status === 400, `status=${badCreate.status}`);
  check('H2. audit: kegagalan validasi 400 TIDAK menambah audit sukses create', (await countOwnSuccess('surat_masuk.create')) === 1, `jumlah=${await countOwnSuccess('surat_masuk.create')}`);

  const missingId = 999999999;
  const updateMissing = await callApi(`/api/surat-masuk/${missingId}`, { method: 'PUT', cookie: cA, payload: suratMasukBody(`${PREFIX}TIDAK-ADA`) });
  check('H3. PUT id tak ada → 404 (perilaku lama utuh)', updateMissing.status === 404, `status=${updateMissing.status}`);
  check(
    'H4. audit: 404 tidak menghasilkan audit sukses update / entity palsu',
    (await countOwnSuccess('surat_masuk.update')) === 1
      && (await countOwnAudit(`action = 'surat_masuk.update' AND entity_id = $1`, [missingId])) === 0,
    `update_sukses=${await countOwnSuccess('surat_masuk.update')}`,
  );

  const statusMissing = await callApi(`/api/disposisi/${missingId}/status`, { method: 'PUT', cookie: cA, payload: { status: 'selesai' } });
  check('H5. PUT status id tak ada → 404 (perilaku lama utuh)', statusMissing.status === 404, `status=${statusMissing.status}`);
  check(
    'H6. audit: 404 status tidak menambah audit sukses',
    (await countOwnSuccess('disposisi.status_update')) === 2
      && (await countOwnAudit(`action = 'disposisi.status_update' AND entity_id = $1`, [missingId])) === 0,
    `status_update_sukses=${await countOwnSuccess('disposisi.status_update')}`,
  );

  // ---- I. Request ANONIM tidak membanjiri audit ----
  const ownBeforeAnon = await countOwnAudit();
  const allBeforeAnon = await countAllAudit();
  const anonPost = await callApi('/api/surat-masuk', { method: 'POST', payload: suratMasukBody(`${PREFIX}ANONIM`) });
  check('I1. request anonim POST surat → 401 (requireAuth di depan requireRole)', anonPost.status === 401, `status=${anonPost.status}`);
  check('I2. request anonim TIDAK menambah baris audit (anti-flood)', (await countOwnAudit()) === ownBeforeAnon, `sebelum=${ownBeforeAnon}, sesudah=${await countOwnAudit()}`);
  check('I3. total baris audit TABEL tidak berubah (semua aktor, termasuk actor NULL)', (await countAllAudit()) === allBeforeAnon, `sebelum=${allBeforeAnon}, sesudah=${await countAllAudit()}`);
  check('I4. request anonim tidak menghasilkan baris outcome=denied', (await countDeniedSinceBaseline()) === 0, `denied=${await countDeniedSinceBaseline()}`);

  // ---- J. Penolakan RBAC (pimpinan — role baca) ----
  const countSuratBefore = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM surat_masuk')).rows[0]?.n);
  const deniedCreate = await callApi('/api/surat-masuk', { method: 'POST', cookie: cPin, payload: suratMasukBody(`${PREFIX}DITOLAK`) });
  check('J3. pimpinan POST surat → 403 dengan pesan persis (hak akses tak berubah)', deniedCreate.status === 403 && obj(deniedCreate.body).error === SAFE_403, `status=${deniedCreate.status}`);
  const countSuratAfter = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM surat_masuk')).rows[0]?.n);
  check('J4. penolakan tidak menulis data: jumlah surat_masuk tidak berubah', countSuratBefore === countSuratAfter, `sebelum=${countSuratBefore}, sesudah=${countSuratAfter}`);

  const auditDeniedCreate = await findOwnAudit(`action = 'surat_masuk.create' AND outcome = 'denied'`);
  check(
    'J5. audit: penolakan tercatat outcome=denied, aktor pimpinan',
    matches(auditDeniedCreate, { action: 'surat_masuk.create', outcome: 'denied', actor_username: PIMPINAN.username, actor_role: PIMPINAN.role, entity_type: 'surat_masuk' })
      && detailText(auditDeniedCreate, 'method') === 'POST',
    `${short(auditDeniedCreate)}, method=${detailText(auditDeniedCreate, 'method')}`,
  );
  check('J6. audit: penolakan create tidak dihitung sebagai sukses', (await countOwnSuccess('surat_masuk.create')) === 1, `sukses=${await countOwnSuccess('surat_masuk.create')}`);

  const deniedUpload = await uploadDocument(cPin, 'masuk', smId, `${PREFIX}ditolak.pdf`, pdfBytes('tidak penting'));
  check('J7. pimpinan upload lampiran → 403 dengan pesan persis (belum menulis file)', deniedUpload.status === 403 && obj(deniedUpload.body).error === SAFE_403, `status=${deniedUpload.status}`);
  const auditDeniedUpload = await findOwnAudit(`action = 'document.upload' AND outcome = 'denied'`);
  check(
    'J8. audit: penolakan upload memakai entity surat INDUK (bukan mengklaim id dokumen)',
    matches(auditDeniedUpload, { action: 'document.upload', outcome: 'denied', actor_username: PIMPINAN.username, entity_type: 'surat_masuk', entity_id: String(smId) }),
    short(auditDeniedUpload),
  );

  const deniedStatus = await callApi(`/api/disposisi/${dispId}/status`, { method: 'PUT', cookie: cPin, payload: { status: 'selesai' } });
  check('J9. pimpinan ubah status disposisi → 403 dengan pesan persis', deniedStatus.status === 403 && obj(deniedStatus.body).error === SAFE_403, `status=${deniedStatus.status}`);
  const auditDeniedStatus = await findOwnAudit(`action = 'disposisi.status_update' AND outcome = 'denied'`);
  check(
    'J10. audit: penolakan status_update tercatat + entity_id tepat',
    matches(auditDeniedStatus, { action: 'disposisi.status_update', outcome: 'denied', actor_username: PIMPINAN.username, entity_type: 'disposisi', entity_id: String(dispId) })
      && detailText(auditDeniedStatus, 'method') === 'PUT',
    `${short(auditDeniedStatus)}, method=${detailText(auditDeniedStatus, 'method')}`,
  );
  const statusAfterDenied = await pool.query<{ status: string }>('SELECT status FROM disposisi WHERE id = $1', [dispId]);
  check('J11. status disposisi TIDAK berubah oleh percobaan ditolak', statusAfterDenied.rows[0]?.status === 'menunggu', `status=${statusAfterDenied.rows[0]?.status}`);
  check('J12. total baris audit denied = 3', (await countOwnAudit(`outcome = 'denied'`)) === 3, `jumlah=${await countOwnAudit(`outcome = 'denied'`)}`);

  // Tepat SATU baris per penolakan. Tiga permintaan ditolak → tiga baris,
  // satu per action. Bila ada middleware ganda (requireRole + requireRoleAudited
  // berantai), SATU permintaan bisa menghasilkan 2 baris (audit ganda) ATAU
  // 0 baris (requireRole biasa menjawab lebih dulu) → check ini gagal.
  check(
    'J13. tepat SATU baris denied per penolakan (deteksi middleware ganda/duplikat)',
    (await countOwnAudit(`action = 'surat_masuk.create' AND outcome = 'denied'`)) === 1
      && (await countOwnAudit(`action = 'document.upload' AND outcome = 'denied'`)) === 1
      && (await countOwnAudit(`action = 'disposisi.status_update' AND outcome = 'denied'`)) === 1,
    `create=${await countOwnAudit(`action = 'surat_masuk.create' AND outcome = 'denied'`)}, `
      + `upload=${await countOwnAudit(`action = 'document.upload' AND outcome = 'denied'`)}, `
      + `status=${await countOwnAudit(`action = 'disposisi.status_update' AND outcome = 'denied'`)}`,
  );
  check(
    'J14. aktor denied dari req.authUser (user_id = id pimpinan, bukan body/header)',
    matches(auditDeniedCreate, { user_id: pimpinanId })
      && matches(auditDeniedUpload, { user_id: pimpinanId })
      && matches(auditDeniedStatus, { user_id: pimpinanId }),
    `create=${auditDeniedCreate?.user_id}, upload=${auditDeniedUpload?.user_id}, status=${auditDeniedStatus?.user_id} (id_pimpinan=${pimpinanId})`,
  );

  // Pembanding: middleware TIDAK diaudit (requireRole biasa) harus tetap
  // perilaku lamanya — role baca lolos, tanpa baris audit sama sekali.
  const totalBeforeRead = await countAllAudit();
  const readPimpinan = await callApi('/api/surat-masuk', { cookie: cPin });
  check('J15. pembanding: endpoint baca (requireRole biasa) — pimpinan tetap 200', readPimpinan.status === 200, `status=${readPimpinan.status}`);
  check('J16. pembanding: endpoint baca TIDAK menulis baris audit', (await countAllAudit()) === totalBeforeRead, `sebelum=${totalBeforeRead}, sesudah=${await countAllAudit()}`);

  // Pembanding jalur 403 pada requireRole NON-audited (route _test/rbac,
  // hanya aktif bila server dijalankan dengan RBAC_TEST_ROUTES=true).
  // Probe memakai jalur yang DIIZINKAN untuk petugas untuk memastikan route
  // benar-benar ter-mount — kalau tidak, skip (bukan dianggap lulus).
  const totalBeforePlain = await countAllAudit();
  const deniedBeforePlain = await countDeniedSinceBaseline();
  const plainProbe = await callApi('/api/_test/rbac/baca', { cookie: cP });
  const routesActive = obj(plainProbe.body).scope === 'baca-monitoring';
  if (!routesActive) {
    console.log(`SKIP | J17. route _test/rbac tidak aktif (probe status=${plainProbe.status}) — jalankan server dengan RBAC_TEST_ROUTES=true untuk menguji 403 requireRole non-audited`);
  } else {
    const plainDenied = await callApi('/api/_test/rbac/admin', { cookie: cP });
    check(
      'J17. requireRole non-audited: 403 pesan identik TANPA baris denied',
      plainDenied.status === 403
        && obj(plainDenied.body).error === SAFE_403
        && (await countAllAudit()) === totalBeforePlain
        && (await countDeniedSinceBaseline()) === deniedBeforePlain,
      `status=${plainDenied.status}, denied_setelah=${await countDeniedSinceBaseline()}`,
    );
  }

  // ---- J18-J21. Penolakan TULIS petugas (Phase 2H-6: tulis hanya admin) ----
  const petugasDeniedSurat = await callApi('/api/surat-masuk', { method: 'POST', cookie: cP, payload: suratMasukBody(`${PREFIX}PETUGAS-DITOLAK`) });
  check('J18. petugas POST surat → 403 dengan pesan persis (2H-6)', petugasDeniedSurat.status === 403 && obj(petugasDeniedSurat.body).error === SAFE_403, `status=${petugasDeniedSurat.status}`);
  const auditPetugasDenied = await findOwnAudit(`action = 'surat_masuk.create' AND outcome = 'denied' AND actor_username = $1`, [PETUGAS.username]);
  check(
    'J19. audit: penolakan petugas tercatat outcome=denied dengan snapshotnya',
    matches(auditPetugasDenied, { action: 'surat_masuk.create', outcome: 'denied', actor_username: PETUGAS.username, actor_role: PETUGAS.role, user_id: petugasId }),
    short(auditPetugasDenied),
  );
  const countPetugasAttempt = await pool.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM surat_masuk WHERE nomor_surat = $1',
    [`${PREFIX}PETUGAS-DITOLAK`],
  );
  check(
    'J20. penolakan petugas tidak menulis baris & tidak menambah sukses create',
    Number(countPetugasAttempt.rows[0]?.n) === 0 && (await countOwnSuccess('surat_masuk.create')) === 1,
    `rows=${countPetugasAttempt.rows[0]?.n}, sukses=${await countOwnSuccess('surat_masuk.create')}`,
  );
  const petugasDeniedUpload = await uploadDocument(cP, 'masuk', smId, `${PREFIX}petugas-ditolak.pdf`, pdfBytes('tidak penting'));
  check('J21. petugas upload lampiran → 403 dengan pesan persis (2H-6)', petugasDeniedUpload.status === 403 && obj(petugasDeniedUpload.body).error === SAFE_403, `status=${petugasDeniedUpload.status}`);

  // ---- K. Hapus dokumen + surat (soft delete) ----
  const delDoc = await callApi(`/api/documents/${docId1}`, { method: 'DELETE', cookie: cA });
  check('K1. DELETE /api/documents/:id → 200 (perilaku lama utuh)', delDoc.status === 200, `status=${delDoc.status}`);
  const auditDelDoc = await findOwnAudit(`action = 'document.delete' AND outcome = 'success' AND entity_id = $1`, [docId1]);
  check(
    'K2. audit: document.delete success + soft_delete di details',
    matches(auditDelDoc, { action: 'document.delete', outcome: 'success', entity_type: 'document', entity_id: String(docId1) })
      && detailText(auditDelDoc, 'soft_delete') === 'true',
    short(auditDelDoc),
  );

  const delSm = await callApi(`/api/surat-masuk/${smId}`, { method: 'DELETE', cookie: cA });
  check('K3. DELETE /api/surat-masuk/:id → 200 (perilaku lama utuh)', delSm.status === 200, `status=${delSm.status}`);
  const auditDelSm = await findOwnAudit(`action = 'surat_masuk.delete' AND outcome = 'success' AND entity_id = $1`, [smId]);
  check('K4. audit: surat_masuk.delete success + entity_id tepat', matches(auditDelSm, { action: 'surat_masuk.delete', outcome: 'success', entity_type: 'surat_masuk', entity_id: String(smId) }), short(auditDelSm));

  const delSk = await callApi(`/api/surat-keluar/${skId}`, { method: 'DELETE', cookie: cA });
  check('K5. DELETE /api/surat-keluar/:id → 200 (perilaku lama utuh)', delSk.status === 200, `status=${delSk.status}`);
  const auditDelSk = await findOwnAudit(`action = 'surat_keluar.delete' AND outcome = 'success' AND entity_id = $1`, [skId]);
  check('K6. audit: surat_keluar.delete success + entity_id tepat', matches(auditDelSk, { action: 'surat_keluar.delete', outcome: 'success', entity_type: 'surat_keluar', entity_id: String(skId) }), short(auditDelSk));

  // ---- L. Gagal pasca-hapus tidak menambah audit sukses ----
  const delSmAgain = await callApi(`/api/surat-masuk/${smId}`, { method: 'DELETE', cookie: cA });
  check('L1. DELETE surat yang sudah terhapus → 404 (perilaku lama utuh)', delSmAgain.status === 404, `status=${delSmAgain.status}`);
  check('L2. audit: hapus ganda TIDAK menambah baris sukses', (await countOwnSuccess('surat_masuk.delete')) === 1, `jumlah=${await countOwnSuccess('surat_masuk.delete')}`);

  const delDocAgain = await callApi(`/api/documents/${docId1}`, { method: 'DELETE', cookie: cA });
  check('L3. DELETE dokumen yang sudah terhapus → 404 (perilaku lama utuh)', delDocAgain.status === 404, `status=${delDocAgain.status}`);
  check('L4. audit: hapus dokumen ganda TIDAK menambah baris sukses', (await countOwnSuccess('document.delete')) === 1, `jumlah=${await countOwnSuccess('document.delete')}`);

  const statusAfterSuratHapus = await callApi(`/api/disposisi/${dispId}/status`, { method: 'PUT', cookie: cA, payload: { status: 'selesai' } });
  check('L5. status update saat induk terhapus → 404 (perilaku lama utuh)', statusAfterSuratHapus.status === 404, `status=${statusAfterSuratHapus.status}`);
  check('L6. audit: kegagalan itu tidak menambah audit sukses', (await countOwnSuccess('disposisi.status_update')) === 2, `jumlah=${await countOwnSuccess('disposisi.status_update')}`);

  // ---- M. Kerahasiaan & struktur semua baris milik tes ----
  const ownRows = await pool.query<AuditRow>('SELECT * FROM audit_logs WHERE id > $1 AND actor_username LIKE $2 ORDER BY id', [auditAtStart, `${PREFIX}%`]);
  const blob = JSON.stringify(ownRows.rows);
  const sidAdmin = (cookieAdminFixture ?? '').replace('siarsip.sid=', '');
  const sidPetugas = (cookiePetugas ?? '').replace('siarsip.sid=', '');
  const sidPimpinan = (cookiePimpinan ?? '').replace('siarsip.sid=', '');

  check('M1. ada baris audit tersimpan untuk diperiksa', ownRows.rows.length > 0, `baris=${ownRows.rows.length}`);
  check('M2. password fixture TIDAK ada di baris audit manapun', !blob.includes(adminFixturePassword) && !blob.includes(petugasPassword) && !blob.includes(pimpinanPassword), `dicek=${ownRows.rows.length} baris`);
  check('M3. nilai cookie session TIDAK ada di baris audit manapun', sidAdmin.length > 0 && sidPetugas.length > 0 && sidPimpinan.length > 0 && !blob.includes(sidAdmin) && !blob.includes(sidPetugas) && !blob.includes(sidPimpinan), `dicek=${sidAdmin.length + sidPetugas.length + sidPimpinan.length} karakter sid (nilai tidak dicetak)`);
  check('M4. ISI dokumen (penanda konten PDF) TIDAK ada di baris audit manapun', !blob.includes(CONTENT_MARKER), `penanda=${CONTENT_MARKER}`);
  check('M5. string literal password_hash tidak muncul', !blob.includes('password_hash'));

  const forbiddenKeys = ownRows.rows.flatMap((row) =>
    FORBIDDEN_DETAIL_KEYS.filter((key) => row.details !== null && key in row.details),
  );
  check('M6. details tidak memuat kunci kredensial apa pun', forbiddenKeys.length === 0, forbiddenKeys.length ? `kunci terlarang: ${forbiddenKeys.join(', ')}` : `dicek ${ownRows.rows.length} baris`);

  const unknownKeys = new Set<string>();
  for (const row of ownRows.rows) {
    if (row.details === null) continue;
    for (const key of Object.keys(row.details)) {
      if (!ALLOWED_DETAIL_KEYS.includes(key)) unknownKeys.add(key);
    }
  }
  check('M7. details hanya memakai kunci allowlist (metadata minimum)', unknownKeys.size === 0, unknownKeys.size ? `kunci tak dikenal: ${[...unknownKeys].join(', ')}` : `dicek ${ownRows.rows.length} baris`);

  const badOutcome = ownRows.rows.filter((row) => !VALID_OUTCOMES.includes(row.outcome));
  check('M8. semua outcome sah (sesuai ck_audit_logs_outcome)', badOutcome.length === 0, `baris invalid=${badOutcome.length}`);
  const badShape = ownRows.rows.filter((row) => row.action === '' || row.action.length > 50 || !(row.created_at instanceof Date));
  check('M9. semua baris punya action ≤ varchar(50) & created_at', badShape.length === 0, `baris invalid=${badShape.length}`);

  const badActor = ownRows.rows.filter(
    (row) => BUSINESS_ACTIONS.includes(row.action) && (row.actor_username === null || row.actor_role === null || row.user_id === null),
  );
  check('M10. semua baris bisnis punya snapshot aktor (user_id, username, role)', badActor.length === 0, `baris tanpa aktor=${badActor.length}`);
  const badIpUa = ownRows.rows.filter((row) => (row.ip_address ?? '') === '' || (row.user_agent ?? '') !== TEST_AGENT);
  check('M11. semua baris punya ip + user-agent yang diharapkan', badIpUa.length === 0, `baris tanpa ip/ua beda=${badIpUa.length}`);
  const badEntity = ownRows.rows.filter((row) => BUSINESS_ACTIONS.includes(row.action) && row.entity_type === null);
  check('M12. semua baris bisnis punya entity_type', badEntity.length === 0, `baris tanpa entity=${badEntity.length}`);

  const actionSummary = ownRows.rows.map((row) => `${row.action}/${row.outcome}`).sort().join(', ');
  const expectedAll = BUSINESS_ACTIONS.every((action) => ownRows.rows.some((row) => row.action === action && row.outcome === 'success'));
  check('M13. kesepuluh action bisnis punya minimal satu baris success', expectedAll, `aksi=${actionSummary}`);
  check(
    'M14. jumlah sukses per action persis sesuai operasi yang dilakukan',
    (await countOwnSuccess('surat_masuk.create')) === 1
      && (await countOwnSuccess('surat_masuk.update')) === 1
      && (await countOwnSuccess('surat_masuk.delete')) === 1
      && (await countOwnSuccess('surat_keluar.create')) === 1
      && (await countOwnSuccess('surat_keluar.update')) === 1
      && (await countOwnSuccess('surat_keluar.delete')) === 1
      && (await countOwnSuccess('document.upload')) === 2
      && (await countOwnSuccess('document.delete')) === 1
      && (await countOwnSuccess('disposisi.create')) === 1
      && (await countOwnSuccess('disposisi.status_update')) === 2,
    `total_sukses_bisnis=${await countOwnAudit(`outcome = 'success' AND action <> 'login'`)}`,
  );

  // ---- N. Kegagalan penulisan audit tidak melempar (uji unit) ----
  console.log('(catatan: satu baris "[audit] Gagal menulis audit log" di bawah ini adalah BUKTI yang diharapkan)');
  const longAction = `unit-gagal-${'x'.repeat(60)}`; // > varchar(50) → pasti ditolak database
  let businessThrow = false;
  try {
    await recordBusinessAudit(fakeRequest(), {
      action: longAction as unknown as AuditAction,
      entityType: 'surat_masuk',
      entityId: 1,
      description: 'Unit: INSERT audit ditolak database.',
      details: null,
    });
  } catch {
    businessThrow = true;
  }
  check('N1. recordBusinessAudit TIDAK melempar walau INSERT ditolak database', businessThrow === false);
  const stray = await pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_logs WHERE id > $1 AND action = $2`,
    [auditAtStart, longAction],
  );
  check(
    'N2. baris gagal tidak tertulis (tidak ada sisa parsial, di luar prefix aktor)',
    Number(stray.rows[0]?.n ?? -1) === 0,
    `sisa=${stray.rows[0]?.n}`,
  );
}

/** Cleanup HANYA data milik tes — berjalan walau ada kegagalan di tengah. */
async function cleanupOwnFixtures(): Promise<void> {
  const pool = getPool();

  let cleanupAuditOk = true;
  try {
    for (const [label, value] of [['admin', cookieAdminFixture], ['petugas', cookiePetugas], ['pimpinan', cookiePimpinan]] as const) {
      if (!value) continue;
      try {
        await callApi('/api/auth/logout', { method: 'POST', cookie: value });
      } catch {
        console.log(`catatan: logout best-effort "${label}" tidak berhasil`);
      }
    }
    // Audit dihapus SETELAH logout agar baris logout ikut terhapus.
    await pool.query('DELETE FROM audit_logs WHERE id > $1 AND actor_username LIKE $2', [auditAtStart, `${PREFIX}%`]);
  } catch {
    cleanupAuditOk = false;
  }
  check('cleanup: baris audit milik tes dihapus', cleanupAuditOk);

  const steps: Array<[string, string, readonly unknown[]]> = [
    ['cleanup: dokumen prefix dihapus', 'DELETE FROM documents WHERE original_filename LIKE $1', [`${PREFIX}%`]],
    ['cleanup: disposisi pada surat prefix dihapus', 'DELETE FROM disposisi WHERE surat_masuk_id IN (SELECT id FROM surat_masuk WHERE nomor_surat LIKE $1)', [`${PREFIX}%`]],
    ['cleanup: surat masuk prefix dihapus', 'DELETE FROM surat_masuk WHERE nomor_surat LIKE $1', [`${PREFIX}%`]],
    ['cleanup: surat keluar prefix dihapus', 'DELETE FROM surat_keluar WHERE nomor_surat LIKE $1', [`${PREFIX}%`]],
    ['cleanup: user fixture prefix dihapus', 'DELETE FROM users WHERE username LIKE $1', [`${PREFIX}%`]],
  ];
  for (const [label, sql, params] of steps) {
    try {
      await pool.query(sql, [...params]);
      check(label, true);
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 160) : '(tanpa pesan)';
      check(label, false, message);
    }
  }
  console.log('(cleanup selesai: HANYA baris ber-prefix audit-2h3-tmp-; data pengguna lain tidak disentuh)');
}

async function main(): Promise<void> {
  requireTestDatabase(); // 4A: tolak berjalan tanpa DATABASE_URL uji eksplisit
  const health = await callApi('/api/health');
  check('server aktif: GET /api/health = 200', health.status === 200, `status=${health.status}`);
  if (health.status !== 200) {
    console.error(`[2h3-test] Server tidak aktif di ${BASE}.`);
    process.exitCode = 1;
    return;
  }

  const pool = getPool();

  // ---- A. Baseline: pre-clean prefix suite ini, lalu snapshot ----
  try {
    await precleanOwnFixtures();
    check('A1. pre-clean fixture prefix suite ini (bukan cleanup global)', true);
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 200) : '(tanpa pesan)';
    check('A1. pre-clean fixture prefix suite ini (bukan cleanup global)', false, message);
  }

  baseline = await snapshotData();
  const maxId = await pool.query<{ max: string | null }>('SELECT max(id) AS max FROM audit_logs');
  auditAtStart = Number(maxId.rows[0]?.max ?? 0);
  // Sanity check: migrasi 001-006 terpasang. users BEBAS 0 — di database uji
  // bersih semua user adalah fixture sementara yang dibuat & dihapus suite ini.
  check(
    'A2. baseline terbaca & migrasi 001-006 terpasang',
    baseline.counts.migrasi >= 6,
    `users=${baseline.counts.users}, roles=${baseline.counts.roles}, surat_masuk=${baseline.counts.surat_masuk}, surat_keluar=${baseline.counts.surat_keluar}, documents=${baseline.counts.documents}, disposisi=${baseline.counts.disposisi}, audit_id_maks=${auditAtStart}, migrasi=${baseline.counts.migrasi}`,
  );

  // ---- B. Fixture + login (3 login — masih di bawah limit 10/900s) ----
  adminFixturePassword = await createFixtureUser(ADMIN_FIXTURE.username, ADMIN_FIXTURE.role, 'Audit 2H-3 Admin');
  petugasPassword = await createFixtureUser(PETUGAS.username, PETUGAS.role, 'Audit 2H-3 Petugas');
  pimpinanPassword = await createFixtureUser(PIMPINAN.username, PIMPINAN.role, 'Audit 2H-3 Pimpinan');
  const adminFixtureRow = await pool.query<{ id: string }>('SELECT id FROM users WHERE username = $1', [ADMIN_FIXTURE.username]);
  adminFixtureId = adminFixtureRow.rows[0]?.id ?? '';
  const petugasRow = await pool.query<{ id: string }>('SELECT id FROM users WHERE username = $1', [PETUGAS.username]);
  petugasId = petugasRow.rows[0]?.id ?? '';
  const pimpinanRow = await pool.query<{ id: string }>('SELECT id FROM users WHERE username = $1', [PIMPINAN.username]);
  pimpinanId = pimpinanRow.rows[0]?.id ?? '';
  check(
    'B1. fixture admin, petugas & pimpinan dibuat sementara',
    adminFixtureId !== '' && petugasId !== '' && pimpinanId !== '',
    `id_admin=${adminFixtureId}, id_petugas=${petugasId}, id_pimpinan=${pimpinanId} (password tidak dicetak)`,
  );

  const loginAdminFixture = await login(ADMIN_FIXTURE.username, adminFixturePassword);
  cookieAdminFixture = loginAdminFixture.cookie;
  check('B2. login admin (penulis) → 200 + cookie', loginAdminFixture.status === 200 && cookieAdminFixture !== null, `status=${loginAdminFixture.status}`);

  const loginPetugas = await login(PETUGAS.username, petugasPassword);
  cookiePetugas = loginPetugas.cookie;
  check('B3. login petugas → 200 + cookie (baca & penolakan tulis)', loginPetugas.status === 200 && cookiePetugas !== null, `status=${loginPetugas.status}`);

  const loginPimpinan = await login(PIMPINAN.username, pimpinanPassword);
  cookiePimpinan = loginPimpinan.cookie;
  check('B4. login pimpinan → 200 + cookie (pemohon penolakan)', loginPimpinan.status === 200 && cookiePimpinan !== null, `status=${loginPimpinan.status}`);

  if (!cookieAdminFixture || !cookiePetugas || !cookiePimpinan) {
    console.error('[2h3-test] Cookie tidak tersedia — suite dihentikan sebelum operasi mutasi (agar fixture tidak mengambang).');
    process.exitCode = 1;
    await cleanupOwnFixtures();
    await closePool();
    return;
  }

  try {
    await runChecks(pool);
  } finally {
    await cleanupOwnFixtures();
  }

  // ---- O. Kondisi akhir vs baseline (setelah cleanup) ----
  const akhir = await snapshotData();
  check('O1. users & roles kembali seperti baseline', akhir.counts.users === baseline.counts.users && akhir.counts.roles === baseline.counts.roles, `users ${baseline.counts.users}→${akhir.counts.users}, roles ${baseline.counts.roles}→${akhir.counts.roles}`);
  check('O2. baris users identik dengan baseline', akhir.rows.users === baseline.rows.users);
  check('O3. surat_masuk identik dengan baseline', akhir.rows.suratMasuk === baseline.rows.suratMasuk, `count ${baseline.counts.surat_masuk}→${akhir.counts.surat_masuk}`);
  check('O4. surat_keluar identik dengan baseline', akhir.rows.suratKeluar === baseline.rows.suratKeluar, `count ${baseline.counts.surat_keluar}→${akhir.counts.surat_keluar}`);
  check('O5. documents identik dengan baseline', akhir.rows.documents === baseline.rows.documents, `count ${baseline.counts.documents}→${akhir.counts.documents}`);
  check('O6. disposisi identik dengan baseline (termasuk baris milik pengguna lain)', akhir.rows.disposisi === baseline.rows.disposisi, `count ${baseline.counts.disposisi}→${akhir.counts.disposisi}`);

  const ownRemaining = await countOwnAudit();
  check('O7. tidak ada baris audit milik tes tersisa', ownRemaining === 0, `sisa=${ownRemaining}`);

  const totalEnd = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM audit_logs')).rows[0]?.n);
  const baselineTotal = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM audit_logs WHERE id <= $1', [auditAtStart])).rows[0]?.n);
  const nonOwn = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM audit_logs WHERE id > $1 AND (actor_username IS NULL OR actor_username NOT LIKE $2)', [auditAtStart, `${PREFIX}%`])).rows[0]?.n);
  check('O8. total audit_logs = baseline + baris non-tes yang muncul selama tes', totalEnd === baselineTotal + nonOwn, `baseline=${baselineTotal}, non_tes=${nonOwn}, akhir=${totalEnd}`);
  check('O9. migrasi tetap 001-006 (tanpa migrasi baru)', akhir.counts.migrasi === baseline.counts.migrasi && akhir.counts.migrasi >= 6, `migrasi=${akhir.counts.migrasi}`);

  console.log(`\nRingkasan: ${passed} PASS, ${failed} FAIL`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .then(async () => {
    await closePool();
  })
  .catch(async (err: unknown) => {
    const code = (err as { code?: unknown } | undefined)?.code;
    const name = err instanceof Error ? err.name : 'UnknownError';
    const message = err instanceof Error ? err.message.slice(0, 300) : '(tanpa pesan)';
    console.error(`[2h3-test] Gagal (kode: ${typeof code === 'string' ? code : 'unknown'}, tipe: ${name}): ${message}`);
    try {
      await closePool();
    } catch {
      // abaikan
    }
    process.exitCode = 1;
  });
