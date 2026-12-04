import { requireTestDatabase } from './testDbGuard';
import { randomBytes } from 'node:crypto';
import { hashPassword } from '../auth/password';
import { closePool, getPool } from '../db/pool';

/**
 * Integration/API test Phase 2H-4: API BACA log audit — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   1. Start server (kode Phase 2H-4 sudah termuat) — default port 3001,
 *      opsi: AUDIT_TEST_BASE_URL (default http://127.0.0.1:3001).
 *   2. npm run test:audit-2h4
 *
 * PERINGATAN rate limit: suite ini memakai maksimal 4 POST /api/auth/login
 * (3 sukses + 1 gagal; limit server default 10 / 900 detik / IP per proses).
 * Bila digabung dengan suite lain pada proses server yang sama, jalankan
 * bergiliran agar tidak kena 429.
 *
 * Cakupan (sesuai rencana 2H-4 — endpoint GET /api/audit-logs, ADMIN saja):
 *   - anonim → 401 "Belum login." dan TIDAK menambah baris audit
 *   - petugas & pimpinan → 403 dengan pesan ROLE_DENIED persis, dan 403
 *     itu TIDAK menulis baris audit (endpoint baca tidak diaudit — kebijakan 2H-3)
 *   - admin → 200; bentuk { data, pagination }; 13 kolom persis per baris;
 *     tipe field sesuai (id/user_id number, outcome sah, created_at ISO,
 *     details objek|null); pagination.total = hitungan DB
 *   - pagination: default page=1/limit=20, limit di-clamp 100,
 *     page/limit tak sah → 400
 *   - filter: action, outcome (400 bila di luar vocabulary), actor,
 *     rentang hari dari/sampai (termasuk 400 bila terbalik / tanggal tak sah),
 *     filter kombinasi AND, dan hasil = hitungan DB yang sama
 *   - urutan deterministik created_at DESC, id DESC
 *   - membaca TIDAK PERNAH menulis baris audit (total tabel tetap)
 *   - respons tidak membocorkan kredensial (password fixture, password_hash,
 *     nilai cookie sid, URL database, Bearer)
 *   - kecocokan baris hasil API dengan baris di database (snapshot aktor, ip)
 *   - route lama tetap utuh setelah pemasangan router (health, surat-masuk, /me)
 *
 * Data uji dibuat SENDIRI oleh suite ini:
 *   - 3 user fixture dengan password acak (prefix username 'audit-2h4-tmp-')
 *   - baris audit timbul dari perilaku normal: login sukses (3), login gagal
 *     (1, actor = username yang dicoba), dan penolakan RBAC (1, pimpinan POST
 *     surat-masuk → 403 denied). TANPA membuat data bisnis apa pun.
 * Cleanup di blok finally: logout → hapus baris audit (id > baseline AND
 * actor_username LIKE 'audit-2h4-tmp-%') → hapus user fixture. Tidak ada
 * data pihak lain yang disentuh; baseline dibandingkan lagi setelah cleanup.
 * Password tidak pernah dicetak/ditulis ke file.
 */

const BASE = process.env.AUDIT_TEST_BASE_URL ?? 'http://127.0.0.1:3001';
const PREFIX = 'audit-2h4-tmp-';
const ADMIN = { username: `${PREFIX}admin`, role: 'admin', fullName: 'Audit 2H-4 Admin' };
const PETUGAS = { username: `${PREFIX}petugas`, role: 'petugas', fullName: 'Audit 2H-4 Petugas' };
const PIMPINAN = { username: `${PREFIX}pimpinan`, role: 'pimpinan', fullName: 'Audit 2H-4 Pimpinan' };
const UNKNOWN_USER = `${PREFIX}tidak-ada`;
const TEST_AGENT = 'SI-ARSIP-Audit2h4Test/1.0';

const SAFE_400_PAGE = 'Parameter page tidak valid.';
const SAFE_400_LIMIT = 'Parameter limit tidak valid.';
const SAFE_400_OUTCOME = 'Parameter outcome harus salah satu: success, failure, denied.';
const SAFE_401 = 'Belum login.';
const SAFE_403 = 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';

const EXPECTED_COLUMNS = [
  'action', 'actor_role', 'actor_username', 'created_at', 'description',
  'details', 'entity_id', 'entity_type', 'id', 'ip_address', 'outcome',
  'user_agent', 'user_id',
].sort();
const VALID_OUTCOMES = ['success', 'failure', 'denied'];
const FORBIDDEN_SUBSTRINGS = ['password_hash', 'siarsip.sid=', 'postgres://', 'Bearer '];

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
  headers?: Record<string, string>;
}

async function callApi(pathname: string, options: CallOptions = {}): Promise<ApiResult> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.cookie) headers.cookie = options.cookie;
  const method = options.method ?? 'GET';
  let body: BodyInit | undefined;
  if (options.payload !== undefined) {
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

function postLogin(username: string, password: string, extraHeaders: Record<string, string> = {}): Promise<ApiResult> {
  return callApi('/api/auth/login', { method: 'POST', payload: { username, password }, headers: extraHeaders });
}

/** Cookie session dari Set-Cookie. Nilainya TIDAK pernah dicetak. */
function sessionCookie(res: ApiResult): string | null {
  const match = /siarsip\.sid=([^;]+)/.exec(res.headers.get('set-cookie') ?? '');
  return match ? `siarsip.sid=${match[1]}` : null;
}

function obj(body: unknown): Record<string, unknown> {
  return (body ?? {}) as Record<string, unknown>;
}

function arr(body: unknown): unknown[] {
  return Array.isArray(body) ? body : [];
}

// ---------------------------------------------------------------------------
// Helper database (hanya membaca kecuali cleanup fixture milik tes sendiri)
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

// Baseline disimpan di level modul agar tetap terbaca setelah blok finally.
let auditAtStart = 0;
let auditBaseline = 0;
let usersBaseline = 0;
let rolesBaseline = 0;
let suratMasukBaseline = 0;
let suratKeluarBaseline = 0;
let documentsBaseline = 0;
let disposisiBaseline = 0;
let migrationsBaseline = 0;

async function countAllAudit(): Promise<number> {
  const result = await getPool().query<{ n: number }>('SELECT count(*)::int AS n FROM audit_logs');
  return Number(result.rows[0]?.n ?? -1);
}

/** count(*) pada audit_logs dengan WHERE buatan kode (parameterized). */
async function countWhere(where: string, params: unknown[] = []): Promise<number> {
  const result = await getPool().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_logs WHERE ${where}`,
    params,
  );
  return Number(result.rows[0]?.n ?? -1);
}

async function findOwnAudit(where: string, params: readonly unknown[] = []): Promise<AuditRow | undefined> {
  const result = await getPool().query<AuditRow>(
    `SELECT * FROM audit_logs WHERE id > $${params.length + 1} AND ${where} ORDER BY id DESC LIMIT 1`,
    [...params, auditAtStart],
  );
  return result.rows[0];
}

async function createFixtureUser(username: string, role: string, fullName: string): Promise<string> {
  const password = randomBytes(18).toString('base64url');
  const passwordHash = await hashPassword(password);
  const result = await getPool().query(
    `INSERT INTO users (role_id, username, password_hash, full_name, is_active)
     SELECT id, $1, $2, $3, TRUE FROM roles WHERE name = $4`,
    [username, passwordHash, fullName, role],
  );
  if (result.rowCount !== 1) throw new Error(`Gagal membuat fixture user "${username}" (role ${role}).`);
  return password;
}

async function countTable(table: string): Promise<number> {
  const result = await getPool().query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
  return Number(result.rows[0]?.n ?? -1);
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  requireTestDatabase(); // 4A: tolak berjalan tanpa DATABASE_URL uji eksplisit
  const health = await callApi('/api/health');
  check('A1. server aktif: GET /api/health = 200', health.status === 200, `status=${health.status}`);
  if (health.status !== 200) {
    console.error(`[2h4-test] Server tidak aktif di ${BASE}.`);
    process.exitCode = 1;
    return;
  }

  const pool = getPool();
  let adminPassword = '';
  let petugasPassword = '';
  let pimpinanPassword = '';
  let adminId = '';
  let petugasId = '';
  let pimpinanId = '';
  let adminCookie: string | null = null;
  let petugasCookie: string | null = null;
  let pimpinanCookie: string | null = null;

  try {
    // ---- A. Baseline (dibandingkan lagi setelah cleanup) ----
    const maxId = await pool.query<{ max: string | null }>('SELECT max(id) AS max FROM audit_logs');
    auditAtStart = Number(maxId.rows[0]?.max ?? 0);
    auditBaseline = await countAllAudit();
    usersBaseline = await countTable('users');
    rolesBaseline = await countTable('roles');
    suratMasukBaseline = await countTable('surat_masuk');
    suratKeluarBaseline = await countTable('surat_keluar');
    documentsBaseline = await countTable('documents');
    disposisiBaseline = await countTable('disposisi');
    const mig = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM schema_migrations');
    migrationsBaseline = Number(mig.rows[0]?.n ?? -1);
    // users BEBAS 0 — di database uji bersih semua user adalah fixture sementara.
    check(
      'A2. baseline tercatat (audit_logs siap diukur)',
      auditAtStart >= 0 && auditBaseline >= 0 && migrationsBaseline >= 6,
      `audit_total=${auditBaseline}, id_maks=${auditAtStart}, users=${usersBaseline}, migrasi=${migrationsBaseline}`,
    );
    check(
      'A3. baseline tabel bisnis tercatat',
      suratMasukBaseline >= 0 && suratKeluarBaseline >= 0 && documentsBaseline >= 0 && disposisiBaseline >= 0 && rolesBaseline === 3,
      `surat_masuk=${suratMasukBaseline}, surat_keluar=${suratKeluarBaseline}, documents=${documentsBaseline}, disposisi=${disposisiBaseline}, roles=${rolesBaseline}`,
    );

    // ---- B. Anonim: 401, tanpa baris audit ----
    const anon = await callApi('/api/audit-logs');
    check('B1. anonim GET /api/audit-logs → 401 dengan pesan persis', anon.status === 401 && obj(anon.body).error === SAFE_401, `status=${anon.status}`);
    check('B2. anonim tidak menambah baris audit (anti-flood)', (await countAllAudit()) === auditBaseline, `sebelum=${auditBaseline}, sesudah=${await countAllAudit()}`);

    // ---- C. Fixture + login (4 attempt rate limit: 3 sukses + 1 gagal) ----
    adminPassword = await createFixtureUser(ADMIN.username, ADMIN.role, ADMIN.fullName);
    petugasPassword = await createFixtureUser(PETUGAS.username, PETUGAS.role, PETUGAS.fullName);
    pimpinanPassword = await createFixtureUser(PIMPINAN.username, PIMPINAN.role, PIMPINAN.fullName);
    const ids = await pool.query<{ username: string; id: string }>(
      'SELECT username, id FROM users WHERE username = ANY($1::text[])',
      [[ADMIN.username, PETUGAS.username, PIMPINAN.username]],
    );
    adminId = ids.rows.find((row) => row.username === ADMIN.username)?.id ?? '';
    petugasId = ids.rows.find((row) => row.username === PETUGAS.username)?.id ?? '';
    pimpinanId = ids.rows.find((row) => row.username === PIMPINAN.username)?.id ?? '';
    check('C1. tiga user fixture dibuat sementara', adminId !== '' && petugasId !== '' && pimpinanId !== '', `id_admin=${adminId}, id_petugas=${petugasId}, id_pimpinan=${pimpinanId} (password tidak dicetak)`);

    const loginAdmin = await postLogin(ADMIN.username, adminPassword, { 'user-agent': TEST_AGENT });
    adminCookie = sessionCookie(loginAdmin);
    check('C2. login admin → 200 + cookie', loginAdmin.status === 200 && adminCookie !== null, `status=${loginAdmin.status}`);

    const loginPetugas = await postLogin(PETUGAS.username, petugasPassword, { 'user-agent': TEST_AGENT });
    petugasCookie = sessionCookie(loginPetugas);
    check('C3. login petugas → 200 + cookie', loginPetugas.status === 200 && petugasCookie !== null, `status=${loginPetugas.status}`);

    const loginPimpinan = await postLogin(PIMPINAN.username, pimpinanPassword, { 'user-agent': TEST_AGENT });
    pimpinanCookie = sessionCookie(loginPimpinan);
    check('C4. login pimpinan → 200 + cookie', loginPimpinan.status === 200 && pimpinanCookie !== null, `status=${loginPimpinan.status}`);

    const loginGagal = await postLogin(UNKNOWN_USER, 'password-salah-bukan-fixture', { 'user-agent': TEST_AGENT });
    check('C5. login gagal (username tak dikenal) → 401 — memunculkan outcome=failure', loginGagal.status === 401, `status=${loginGagal.status}`);

    // Penolakan RBAC: baris outcome='denied' untuk menguji filter outcome.
    // Body sengaja kosong — penolakan terjadi SEBELUM validasi, tanpa data dibuat.
    const deniedCreate = await callApi('/api/surat-masuk', {
      method: 'POST',
      payload: {},
      cookie: pimpinanCookie ?? undefined,
    });
    check('C6. pimpinan POST surat-masuk → 403 (membuat baris denied untuk uji filter, tanpa data bisnis)', deniedCreate.status === 403 && obj(deniedCreate.body).error === SAFE_403, `status=${deniedCreate.status}`);

    const totalAfterSetup = await countAllAudit();
    check('C7. total baris audit setelah setup tercatat', totalAfterSetup >= auditBaseline + 5, `baseline=${auditBaseline}, sesudah_setup=${totalAfterSetup}`);

    // ---- D. RBAC: admin saja (403 tidak diaudit) ----
    const denyPetugas = await callApi('/api/audit-logs', { cookie: petugasCookie ?? undefined });
    check('D1. petugas GET audit → 403 dengan pesan persis', denyPetugas.status === 403 && obj(denyPetugas.body).error === SAFE_403, `status=${denyPetugas.status}`);

    const denyPimpinan = await callApi('/api/audit-logs', { cookie: pimpinanCookie ?? undefined });
    check('D2. pimpinan GET audit → 403 dengan pesan persis', denyPimpinan.status === 403 && obj(denyPimpinan.body).error === SAFE_403, `status=${denyPimpinan.status}`);

    check('D3. dua penolakan baca TIDAK menulis baris audit (kebijakan 2H-3)', (await countAllAudit()) === totalAfterSetup, `sebelum=${totalAfterSetup}, sesudah=${await countAllAudit()}`);

    const listAdmin = await callApi('/api/audit-logs', { cookie: adminCookie ?? undefined });
    check('D4. admin GET audit → 200', listAdmin.status === 200, `status=${listAdmin.status}`);

    // ---- E. Bentuk respons ----
    const page1 = obj(listAdmin.body);
    const data1 = arr(page1.data);
    const pag1 = obj(page1.pagination);
    check(
      'E1. bentuk respons { data: [], pagination: {...} }',
      Array.isArray(page1.data) && typeof page1.pagination === 'object'
        && typeof pag1.page === 'number' && typeof pag1.limit === 'number'
        && typeof pag1.total === 'number' && typeof pag1.totalPages === 'number',
      `page=${pag1.page}, limit=${pag1.limit}, total=${pag1.total}, totalPages=${pag1.totalPages}`,
    );

    const firstRow = obj(data1[0]);
    const cols = Object.keys(firstRow).sort();
    const colsOk = data1.length > 0 && cols.join(',') === EXPECTED_COLUMNS.join(',');
    check('E2. setiap baris memuat persis 13 kolom audit_logs', colsOk, `kolom=${cols.length}, sesuai=${colsOk}`);

    const typesOk = data1.every((item) => {
      const row = obj(item);
      return typeof row.id === 'number'
        && (row.user_id === null || typeof row.user_id === 'number')
        && typeof row.action === 'string'
        && VALID_OUTCOMES.includes(String(row.outcome))
        && typeof row.created_at === 'string' && !Number.isNaN(Date.parse(row.created_at))
        && (row.details === null || (typeof row.details === 'object' && !Array.isArray(row.details)))
        && (row.ip_address === null || typeof row.ip_address === 'string');
    });
    check('E3. tipe field sah (id/user_id number, outcome valid, created_at ISO, details objek|null)', typesOk && data1.length > 0, `baris=${data1.length}`);

    const dbTotal = await countAllAudit();
    const expectedPages = Math.ceil(dbTotal / Number(pag1.limit));
    check(
      'E4. pagination.total = hitungan DB; totalPages konsisten; default page=1/limit=20',
      pag1.total === dbTotal && pag1.totalPages === expectedPages && pag1.page === 1 && pag1.limit === 20,
      `total=${pag1.total} vs DB=${dbTotal}, pages=${pag1.totalPages} vs ${expectedPages}`,
    );
    check('E5. data.length = min(total, limit)', data1.length === Math.min(dbTotal, Number(pag1.limit)), `data=${data1.length}, min=${Math.min(dbTotal, Number(pag1.limit))}`);

    // ---- F. Pagination ----
    const limit1 = await callApi('/api/audit-logs?limit=1', { cookie: adminCookie ?? undefined });
    check('F1. limit=1 → 1 baris dan pagination.limit=1', limit1.status === 200 && arr(obj(limit1.body).data).length === 1 && obj(obj(limit1.body).pagination).limit === 1, `status=${limit1.status}, baris=${arr(obj(limit1.body).data).length}`);

    const limitBesar = await callApi('/api/audit-logs?limit=9999', { cookie: adminCookie ?? undefined });
    check('F2. limit=9999 di-clamp ke 100 (MAX_LIMIT)', limitBesar.status === 200 && obj(obj(limitBesar.body).pagination).limit === 100, `limit=${obj(obj(limitBesar.body).pagination).limit}`);

    const page2 = await callApi('/api/audit-logs?page=2&limit=2', { cookie: adminCookie ?? undefined });
    check('F3. page=2&limit=2 valid → 200 dengan pagination.page=2', page2.status === 200 && obj(obj(page2.body).pagination).page === 2, `status=${page2.status}`);

    const page0 = await callApi('/api/audit-logs?page=0', { cookie: adminCookie ?? undefined });
    check('F4. page=0 → 400', page0.status === 400 && obj(page0.body).error === SAFE_400_PAGE, `status=${page0.status}`);

    const pageAbc = await callApi('/api/audit-logs?page=abc', { cookie: adminCookie ?? undefined });
    check('F5. page=abc → 400', pageAbc.status === 400 && obj(pageAbc.body).error === SAFE_400_PAGE, `status=${pageAbc.status}`);

    const limit0 = await callApi('/api/audit-logs?limit=0', { cookie: adminCookie ?? undefined });
    check('F6. limit=0 → 400', limit0.status === 400 && obj(limit0.body).error === SAFE_400_LIMIT, `status=${limit0.status}`);

    // ---- G. Filter ----
    const fLogin = await callApi('/api/audit-logs?action=login', { cookie: adminCookie ?? undefined });
    const fLoginRows = arr(obj(fLogin.body).data);
    const dbLogin = await countWhere('action = $1', ['login']);
    check(
      'G1. filter action=login → semua baris login, total = hitungan DB',
      fLogin.status === 200 && fLoginRows.length > 0
        && fLoginRows.every((row) => obj(row).action === 'login')
        && obj(obj(fLogin.body).pagination).total === dbLogin,
      `baris=${fLoginRows.length}, total=${obj(obj(fLogin.body).pagination).total}, DB=${dbLogin}`,
    );

    const fCreate = await callApi('/api/audit-logs?action=surat_masuk.create', { cookie: adminCookie ?? undefined });
    const fCreateRows = arr(obj(fCreate.body).data);
    const dbCreate = await countWhere('action = $1', ['surat_masuk.create']);
    check(
      'G2. filter action=surat_masuk.create → hanya aksi itu (baris denied C6), total = DB',
      fCreate.status === 200 && fCreateRows.length >= 1
        && fCreateRows.every((row) => obj(row).action === 'surat_masuk.create')
        && obj(obj(fCreate.body).pagination).total === dbCreate,
      `baris=${fCreateRows.length}, DB=${dbCreate}`,
    );

    const fAksiKosong = await callApi('/api/audit-logs?action=tidak-ada-aksi', { cookie: adminCookie ?? undefined });
    check('G3. action tak dikenal → 200 dengan total 0 (bukan error)', fAksiKosong.status === 200 && obj(obj(fAksiKosong.body).pagination).total === 0 && arr(obj(fAksiKosong.body).data).length === 0, `status=${fAksiKosong.status}`);

    const fSuccess = await callApi('/api/audit-logs?outcome=success', { cookie: adminCookie ?? undefined });
    const dbSuccess = await countWhere('outcome = $1', ['success']);
    check(
      'G4. filter outcome=success → semua success, total = DB',
      fSuccess.status === 200 && arr(obj(fSuccess.body).data).length > 0
        && arr(obj(fSuccess.body).data).every((row) => obj(row).outcome === 'success')
        && obj(obj(fSuccess.body).pagination).total === dbSuccess,
      `total=${obj(obj(fSuccess.body).pagination).total}, DB=${dbSuccess}`,
    );

    const fDenied = await callApi('/api/audit-logs?outcome=denied', { cookie: adminCookie ?? undefined });
    const fDeniedRows = arr(obj(fDenied.body).data);
    check(
      'G5. filter outcome=denied → semua denied dan memuat action surat_masuk.create',
      fDenied.status === 200 && fDeniedRows.length >= 1
        && fDeniedRows.every((row) => obj(row).outcome === 'denied')
        && fDeniedRows.some((row) => obj(row).action === 'surat_masuk.create'),
      `baris=${fDeniedRows.length}`,
    );

    const fFailure = await callApi('/api/audit-logs?outcome=failure', { cookie: adminCookie ?? undefined });
    const fFailureRows = arr(obj(fFailure.body).data);
    check(
      'G6. filter outcome=failure → semua failure (login gagal C5) dan total = DB',
      fFailure.status === 200 && fFailureRows.length >= 1
        && fFailureRows.every((row) => obj(row).outcome === 'failure')
        && obj(obj(fFailure.body).pagination).total === await countWhere('outcome = $1', ['failure']),
      `baris=${fFailureRows.length}`,
    );

    const fOutcomeSampah = await callApi('/api/audit-logs?outcome=abal-abal', { cookie: adminCookie ?? undefined });
    check('G7. outcome di luar vocabulary → 400', fOutcomeSampah.status === 400 && obj(fOutcomeSampah.body).error === SAFE_400_OUTCOME, `status=${fOutcomeSampah.status}`);

    const fActor = await callApi(`/api/audit-logs?actor=${ADMIN.username}`, { cookie: adminCookie ?? undefined });
    const fActorRows = arr(obj(fActor.body).data);
    const dbActor = await countWhere('actor_username = $1', [ADMIN.username]);
    check(
      'G8. filter actor=admin → semua baris milik admin, total = DB',
      fActor.status === 200 && fActorRows.length >= 1
        && fActorRows.every((row) => obj(row).actor_username === ADMIN.username)
        && obj(obj(fActor.body).pagination).total === dbActor,
      `baris=${fActorRows.length}, DB=${dbActor}`,
    );

    const fActorKosong = await callApi('/api/audit-logs?actor=audit-2h4-tmp-tak-ada', { cookie: adminCookie ?? undefined });
    check('G9. actor tak dikenal → total 0', fActorKosong.status === 200 && obj(obj(fActorKosong.body).pagination).total === 0, `status=${fActorKosong.status}`);

    const fGabungan = await callApi(
      `/api/audit-logs?action=login&outcome=failure&actor=${UNKNOWN_USER}`,
      { cookie: adminCookie ?? undefined },
    );
    check(
      'G10. kombinasi action+outcome+actor (AND) → tepat 1 baris (login gagal C5)',
      fGabungan.status === 200 && obj(obj(fGabungan.body).pagination).total === 1
        && arr(obj(fGabungan.body).data).length === 1,
      `total=${obj(obj(fGabungan.body).pagination).total}`,
    );

    // Rentang hari: pakai hari yang DIPEROLEH DARI DATABASE atas baris
    // login admin → deterministik walau pergantian tengah malam saat tes.
    const adminLogin = await findOwnAudit(`action = 'login' AND actor_username = $1`, [ADMIN.username]);
    const hariBaris = adminLogin
      ? (await pool.query<{ d: string }>('SELECT to_char(created_at, \'YYYY-MM-DD\') AS d FROM audit_logs WHERE id = $1', [adminLogin.id])).rows[0]?.d
      : '';
    const dbHariIni = hariBaris ? await countWhere('created_at::date = $1::date', [hariBaris]) : -1;
    const fHari = await callApi(`/api/audit-logs?dari=${hariBaris}&sampai=${hariBaris}`, { cookie: adminCookie ?? undefined });
    const fHariIds = arr(obj(fHari.body).data).map((row) => obj(row).id);
    check(
      'G11. filter dari=sampai (hari baris login admin) → memuat baris itu, total = DB hari itu',
      fHari.status === 200 && adminLogin !== undefined
        && fHariIds.includes(Number(adminLogin.id))
        && obj(obj(fHari.body).pagination).total === dbHariIni,
      `hari=${hariBaris}, total=${obj(obj(fHari.body).pagination).total}, DB=${dbHariIni}`,
    );

    const besok = new Date(`${hariBaris}T00:00:00Z`);
    besok.setUTCDate(besok.getUTCDate() + 1);
    const hariBesok = besok.toISOString().slice(0, 10);
    const dbHariBesok = await countWhere('created_at::date = $1::date', [hariBesok]);
    const fBesok = await callApi(`/api/audit-logs?dari=${hariBesok}&sampai=${hariBesok}`, { cookie: adminCookie ?? undefined });
    const fBesokIds = arr(obj(fBesok.body).data).map((row) => obj(row).id);
    check(
      'G12. rentang hari lain TIDAK memuat baris login admin',
      fBesok.status === 200 && !fBesokIds.includes(Number(adminLogin?.id ?? -1))
        && obj(obj(fBesok.body).pagination).total === dbHariBesok,
      `hari=${hariBesok}, total=${obj(obj(fBesok.body).pagination).total}, DB=${dbHariBesok}`,
    );

    const fTerbalik = await callApi(`/api/audit-logs?dari=${hariBesok}&sampai=${hariBaris}`, { cookie: adminCookie ?? undefined });
    check('G13. rentang terbalik (dari > sampai) → 400', fTerbalik.status === 400, `status=${fTerbalik.status}`);

    const fTanggalSampah = await callApi('/api/audit-logs?dari=2026-13-45', { cookie: adminCookie ?? undefined });
    check('G14. tanggal tak sah (2026-13-45) → 400', fTanggalSampah.status === 400, `status=${fTanggalSampah.status}`);

    // ---- H. Urutan deterministik ----
    const semua = await callApi('/api/audit-logs?limit=100', { cookie: adminCookie ?? undefined });
    const semuaRows = arr(obj(semua.body).data).map((row) => obj(row));
    let urutanOk = true;
    for (let i = 1; i < semuaRows.length; i += 1) {
      const prev = semuaRows[i - 1];
      const next = semuaRows[i];
      const prevKey = String(prev.created_at);
      const nextKey = String(next.created_at);
      if (prevKey < nextKey || (prevKey === nextKey && Number(prev.id) <= Number(next.id))) {
        urutanOk = false;
        break;
      }
    }
    check('H1. urutan created_at DESC, id DESC pada seluruh baris', semuaRows.length > 0 && urutanOk, `baris=${semuaRows.length}`);

    // ---- I. Integritas & keamanan ----
    const secretScan = [adminPassword, petugasPassword, pimpinanPassword, ...FORBIDDEN_SUBSTRINGS]
      .filter((secret) => semua.raw.includes(secret) || fLogin.raw.includes(secret) || fDenied.raw.includes(secret));
    check('I1. respons API bebas kredensial (password fixture, password_hash, sid, URL DB, Bearer)', secretScan.length === 0, `kecocokan=${secretScan.length}`);

    const dbAdminRow = adminLogin;
    const apiAdminRow = fActorRows.find((row) => obj(row).id === Number(dbAdminRow?.id ?? -1));
    const diffs: string[] = [];
    if (dbAdminRow === undefined) diffs.push('baris DB tidak ditemukan');
    if (apiAdminRow === undefined) diffs.push('baris API tidak ditemukan');
    if (dbAdminRow !== undefined && apiAdminRow !== undefined) {
      const api = obj(apiAdminRow);
      const pairs: Array<[string, unknown, unknown]> = [
        ['user_id', api.user_id, Number(dbAdminRow.user_id)],
        ['actor_role', api.actor_role, dbAdminRow.actor_role],
        ['outcome', api.outcome, dbAdminRow.outcome],
        ['ip_address', api.ip_address, dbAdminRow.ip_address],
        ['action', api.action, dbAdminRow.action],
        ['entity_type', api.entity_type, dbAdminRow.entity_type],
        ['entity_id', api.entity_id, dbAdminRow.entity_id === null ? null : Number(dbAdminRow.entity_id)],
        ['description', api.description, dbAdminRow.description],
        ['actor_username', api.actor_username, dbAdminRow.actor_username],
      ];
      for (const [key, apiValue, dbValue] of pairs) {
        if (apiValue !== dbValue) diffs.push(`${key}: api=${JSON.stringify(apiValue)} db=${JSON.stringify(dbValue)}`);
      }
    }
    check('I2. baris hasil API identik dengan baris DB (snapshot aktor, ip, outcome, entity)', diffs.length === 0, diffs.join('; ') || 'semua 9 field cocok');
    check(
      'I3. ip_address terisi pada baris login (metadata audit utuh)',
      typeof firstRow.ip_address === 'string' && firstRow.ip_address.length > 0,
      `ip=${firstRow.ip_address}`,
    );

    // ---- J. Route lama tetap utuh setelah pemasangan router baru ----
    const meAdmin = await callApi('/api/auth/me', { cookie: adminCookie ?? undefined });
    check('J1. /api/auth/me admin → 200 + role admin', meAdmin.status === 200 && obj(obj(meAdmin.body).user).role === 'admin', `status=${meAdmin.status}`);

    const suratLama = await callApi('/api/surat-masuk?limit=1', { cookie: petugasCookie ?? undefined });
    check('J2. GET /api/surat-masuk (route lama) tetap 200 untuk petugas', suratLama.status === 200, `status=${suratLama.status}`);

    const totalSekarang = await countAllAudit();
    check(
      'I4. SELURUH siklus membaca audit tidak menulis satu baris pun',
      totalSekarang === totalAfterSetup,
      `setelah_setup=${totalAfterSetup}, sekarang=${totalSekarang}`,
    );
  } finally {
    // ---- Cleanup HANYA data milik tes (prefix 'audit-2h4-tmp-') ----
    // Urutan penting: logout DULU (menutup session → baris logout ikut
    // tercatat dengan prefix), baru baris audit dihapus, baru user dihapus.
    for (const [key, value] of [['admin', adminCookie], ['petugas', petugasCookie], ['pimpinan', pimpinanCookie]] as const) {
      if (!value) continue;
      try {
        await callApi('/api/auth/logout', { method: 'POST', cookie: value });
      } catch {
        console.log(`catatan: logout best-effort "${key}" tidak berhasil`);
      }
    }

    let cleanupAuditOk = true;
    try {
      await pool.query('DELETE FROM audit_logs WHERE id > $1 AND actor_username LIKE $2', [auditAtStart, `${PREFIX}%`]);
    } catch {
      cleanupAuditOk = false;
    }
    check('K1. cleanup: baris audit milik tes dihapus', cleanupAuditOk);

    let cleanupUserOk = true;
    try {
      await pool.query('DELETE FROM users WHERE username LIKE $1', [`${PREFIX}%`]);
    } catch {
      cleanupUserOk = false;
    }
    check('K2. cleanup: user fixture (prefix audit-2h4-tmp-) dihapus', cleanupUserOk);
    console.log('(cleanup selesai: baris audit milik tes + user fixture + session tes; data pengguna lain tidak disentuh)');
  }

  // ---- Kondisi akhir vs baseline ----
  const usersEnd = await countTable('users');
  const rolesEnd = await countTable('roles');
  const suratMasukEnd = await countTable('surat_masuk');
  const suratKeluarEnd = await countTable('surat_keluar');
  const documentsEnd = await countTable('documents');
  const disposisiEnd = await countTable('disposisi');
  const auditOwnEnd = await countWhere('id > $1 AND actor_username LIKE $2', [auditAtStart, `${PREFIX}%`]);
  const auditTotalEnd = await countAllAudit();
  const migrationsEnd = await countTable('schema_migrations');

  check('L1. DB akhir: jumlah users kembali seperti awal', usersEnd === usersBaseline, `awal=${usersBaseline}, akhir=${usersEnd}`);
  check('L2. DB akhir: total audit_logs kembali seperti awal', auditTotalEnd === auditBaseline, `awal=${auditBaseline}, akhir=${auditTotalEnd}`);
  check('L3. DB akhir: tidak ada baris audit milik tes tersisa', auditOwnEnd === 0, `sisa=${auditOwnEnd}`);
  check(
    'L4. DB akhir: roles & data bisnis tidak berubah',
    rolesEnd === rolesBaseline && suratMasukEnd === suratMasukBaseline
      && suratKeluarEnd === suratKeluarBaseline && documentsEnd === documentsBaseline
      && disposisiEnd === disposisiBaseline,
    `roles=${rolesEnd}, surat_masuk=${suratMasukEnd}/${suratMasukBaseline}, surat_keluar=${suratKeluarEnd}, documents=${documentsEnd}, disposisi=${disposisiEnd}`,
  );
  check('L5. DB akhir: jumlah migrasi tidak berubah (tanpa migrasi baru)', migrationsEnd === migrationsBaseline, `awal=${migrationsBaseline}, akhir=${migrationsEnd}`);

  const cons = await pool.query<{ conname: string; contype: string; confdeltype: string | null }>(
    `SELECT conname, contype, confdeltype
       FROM pg_constraint
      WHERE conrelid = 'audit_logs'::regclass
        AND conname IN ('ck_audit_logs_outcome', 'fk_audit_logs_user')`,
  );
  const ck = cons.rows.find((row) => row.conname === 'ck_audit_logs_outcome');
  const fk = cons.rows.find((row) => row.conname === 'fk_audit_logs_user');
  check(
    'L6. konstraint audit DIPERTAHANKAN (ck_audit_logs_outcome + FK SET NULL)',
    ck?.contype === 'c' && fk?.contype === 'f' && fk.confdeltype === 'n',
    `ck=${ck?.contype ?? 'tidak ada'}, fk_on_delete=${fk?.confdeltype ?? 'tidak ada'}`,
  );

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
    console.error(`[2h4-test] Gagal (kode: ${typeof code === 'string' ? code : 'unknown'}, tipe: ${name}): ${message}`);
    try {
      await closePool();
    } catch {
      // abaikan
    }
    process.exitCode = 1;
  });
