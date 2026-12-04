import { requireTestDatabase } from './testDbGuard';
import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { recordAudit, type AuditOutcome } from '../audit/audit';
import { hashPassword } from '../auth/password';
import { closePool, getPool } from '../db/pool';

/**
 * Integration/API test Phase 2H-2: Audit Logging Autentikasi — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   1. Start server (kode Phase 2H-2 sudah termuat) — default port 3001,
 *      opsi: AUDIT_TEST_BASE_URL (default http://127.0.0.1:3001).
 *   2. npm run test:audit
 *
 * PERINGATAN rate limit: tiap suite memakai maksimal 5 POST /api/auth/login
 * (limit server default 10 / 900 detik / IP). Bila digabung dengan suite lain
 * pada proses server yang sama, jalankan bergiliran agar tidak kena 429.
 *
 * Cakupan (sesuai tugas 2H-2):
 *   - struktur kolom/konstraint audit_logs (termasuk ck_audit_logs_outcome
 *     dan FK user_id ON DELETE SET NULL yang wajib dipertahankan)
 *   - login SUKSES tercatat (user_id, actor_username, actor_role, entity,
 *     ip, user_agent, outcome=success) dan perilaku lama tetap sama
 *     (respons 200 tanpa password_hash, /me 200, last_login_at terisi)
 *   - login GAGAL tercatat: user tak dikenal (user_id NULL + username yang
 *     dicoba), password salah, dan body tidak valid → 400
 *   - logout tercatat dengan snapshot identitas (user_id, username, role)
 *   - logout tanpa session TIDAK menambah baris (endpoint ini tanpa auth,
 *     tidak boleh jadi pintu banjir audit_logs)
 *   - user dihapus → logout tetap 200 dan audit tetap tersimpan (bukti
 *     FK SET NULL + snapshot, bukan RESTRICT)
 *   - kerahasiaan: password mentah, password_hash, dan nilai cookie session
 *     TIDAK ada di satu pun baris audit; details tidak memuat kunci kredensial
 *   - recordAudit TIDAK melempar error walau INSERT ditolak database
 *     (meniru kegagalan penulisan audit → login/logout tetap jalan)
 *
 * Fixture user dibuat SEMENTARA dengan password acak dan dihapus di blok
 * finally. Baris audit milik tes dikenali lewat prefix username 'audit-tmp-'
 * DAN id > id audit maksimum saat mulai → tidak ada baris milik pihak lain
 * yang disentuh. Cleanup TIDAK PERNAH menyentuh data selain prefix tsb.
 * Password tidak pernah dicetak/ditulis ke file.
 */

const BASE = process.env.AUDIT_TEST_BASE_URL ?? 'http://127.0.0.1:3001';
const PREFIX = 'audit-tmp-';
const FIXTURE_USER = { username: 'audit-tmp-petugas', role: 'petugas', fullName: 'Audit TMP Petugas' };
const DELETED_USER = { username: 'audit-tmp-dihapus', role: 'petugas', fullName: 'Audit TMP Dihapus' };
const UNKNOWN_USER = 'audit-tmp-tidak-ada';
const INVALID_USER = 'audit-tmp-tanpa-password';
const UNIT_USER = 'audit-tmp-unit';
const TEST_AGENT = 'SI-ARSIP-AuditTest/1.0';

const SAFE_400 = 'Username dan password wajib diisi dengan format yang benar.';
const SAFE_401 = 'Username atau password salah.';

const REQUIRED_COLUMNS = [
  'id', 'user_id', 'action', 'entity_type', 'entity_id', 'description',
  'ip_address', 'user_agent', 'created_at',
  'actor_username', 'actor_role', 'outcome', 'details',
];
const VALID_OUTCOMES = ['success', 'failure', 'denied'];
const FORBIDDEN_DETAIL_KEYS = ['password', 'password_hash', 'cookie', 'token', 'session', 'sid', 'secret'];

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

let auditAtStart = 0;

/** Baris audit milik tes ini saja (id di atas baseline + prefix fixture). */
async function findAudit(where: string, params: readonly unknown[] = []): Promise<AuditRow | undefined> {
  const result = await getPool().query<AuditRow>(
    `SELECT * FROM audit_logs WHERE id > $${params.length + 1} AND ${where} ORDER BY id DESC LIMIT 1`,
    [...params, auditAtStart],
  );
  return result.rows[0];
}

async function countOwnAudit(): Promise<number> {
  const result = await getPool().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_logs WHERE id > $1 AND actor_username LIKE $2`,
    [auditAtStart, `${PREFIX}%`],
  );
  return Number(result.rows[0]?.n ?? -1);
}

async function countAllAudit(): Promise<number> {
  const result = await getPool().query<{ n: number }>('SELECT count(*)::int AS n FROM audit_logs');
  return Number(result.rows[0]?.n ?? -1);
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

function detailValue(row: AuditRow | undefined, key: string): unknown {
  return row?.details?.[key];
}

function detailText(row: AuditRow | undefined, key: string): string {
  const value = detailValue(row, key);
  if (typeof value === 'string') return value;
  // jsonb mengembalikan angka sebagai number (mis. session_user_id)
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  return '';
}

/** Request tiruan untuk menguji recordAudit langsung dari tes. */
function fakeRequest(ip: string): Request {
  return {
    ip,
    get: (name: string) => (name.toLowerCase() === 'user-agent' ? 'unit-test-agent' : undefined),
  } as unknown as Request;
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  requireTestDatabase(); // 4A: tolak berjalan tanpa DATABASE_URL uji eksplisit
  const health = await callApi('/api/health');
  check('server aktif: GET /api/health = 200', health.status === 200, `status=${health.status}`);
  if (health.status !== 200) {
    console.error(`[2h2-test] Server tidak aktif di ${BASE}.`);
    process.exitCode = 1;
    return;
  }

  const pool = getPool();
  let fixturePassword = '';
  let deletedPassword = '';
  let deletedUserId = '';
  let cookie: string | null = null;
  let cookieDeleted: string | null = null;

  try {
    // ---- A. Struktur tabel audit (migrasi 006 wajib terpasang) ----
    const columns = await pool.query<{ column_name: string }>(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'audit_logs'",
    );
    const columnNames = new Set(columns.rows.map((row) => row.column_name));
    const missing = REQUIRED_COLUMNS.filter((name) => !columnNames.has(name));
    check('A1. struktur: 13 kolom audit_logs tersedia (001 + 006)', missing.length === 0, missing.length ? `hilang: ${missing.join(', ')}` : `kolom=${columnNames.size}`);

    const constraints = await pool.query<{ conname: string; contype: string; confdeltype: string | null }>(
      `SELECT conname, contype, confdeltype
         FROM pg_constraint
        WHERE conrelid = 'audit_logs'::regclass
          AND conname IN ('ck_audit_logs_outcome', 'fk_audit_logs_user')`,
    );
    const ck = constraints.rows.find((row) => row.conname === 'ck_audit_logs_outcome');
    check('A2. struktur: ck_audit_logs_outcome DIPERTAHANKAN', ck?.contype === 'c', `contype=${ck?.contype ?? 'tidak ada'}`);
    const fk = constraints.rows.find((row) => row.conname === 'fk_audit_logs_user');
    check('A3. struktur: fk_audit_logs_user tetap ON DELETE SET NULL', fk?.contype === 'f' && fk.confdeltype === 'n', `confdeltype=${fk?.confdeltype ?? 'tidak ada'}`);

    const migrations = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM schema_migrations');
    check('A4. migration >= 6 (001-006 terpasang)', Number(migrations.rows[0]?.n) >= 6, `migrations=${migrations.rows[0]?.n}`);

    // ---- B. Baseline data (dibandingkan lagi di akhir) ----
    usersBaseline = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM users')).rows[0]?.n);
    rolesBaseline = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM roles')).rows[0]?.n);
    suratBaseline = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM surat_masuk')).rows[0]?.n);
    disposisiBaseline = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM disposisi')).rows[0]?.n);
    auditBaseline = await countAllAudit();
    const maxId = await pool.query<{ max: string | null }>('SELECT max(id) AS max FROM audit_logs');
    auditAtStart = Number(maxId.rows[0]?.max ?? 0);
    // Sanity check: DB terbaca & roles ter-seed (dibutuhkan pembuatan fixture).
    // users BEBAS 0 — di database uji bersih semua user adalah fixture sementara.
    check('B1. baseline terbaca (roles = 3, users bebas)', rolesBaseline === 3, `users=${usersBaseline}, roles=${rolesBaseline}, audit=${auditBaseline}, audit_id_maks=${auditAtStart}`);

    fixturePassword = await createFixtureUser(FIXTURE_USER.username, FIXTURE_USER.role, FIXTURE_USER.fullName);
    deletedPassword = await createFixtureUser(DELETED_USER.username, DELETED_USER.role, DELETED_USER.fullName);
    const fixtureRow = await pool.query<{ id: string; password_hash: string }>(
      'SELECT id, password_hash FROM users WHERE username = $1',
      [FIXTURE_USER.username],
    );
    const fixtureId = fixtureRow.rows[0]?.id ?? '';
    const fixtureHash = fixtureRow.rows[0]?.password_hash ?? '';
    const deletedRow = await pool.query<{ id: string }>('SELECT id FROM users WHERE username = $1', [DELETED_USER.username]);
    deletedUserId = deletedRow.rows[0]?.id ?? '';
    check('B2. fixture user dibuat sementara', fixtureId !== '' && fixtureHash !== '' && deletedUserId !== '', `id_petugas=${fixtureId}, id_dihapus=${deletedUserId} (password tidak dicetak)`);

    // ---- C. Login gagal: user tidak dikenal ----
    const failUnknown = await postLogin(UNKNOWN_USER, fixturePassword);
    check('C1. login user tak dikenal → 401 dengan pesan sama', failUnknown.status === 401 && obj(failUnknown.body).error === SAFE_401, `status=${failUnknown.status}`);

    const auditUnknown = await findAudit(`action = 'login' AND outcome = 'failure' AND actor_username = $1`, [UNKNOWN_USER]);
    check('C2. audit: login gagal (user tak dikenal) tercatat', auditUnknown !== undefined, `id=${auditUnknown?.id ?? 'tidak ada'}`);
    check('C3. audit: user_id & actor_role NULL, username yang dicoba tersimpan', auditUnknown?.user_id === null && auditUnknown?.actor_role === null && auditUnknown?.actor_username === UNKNOWN_USER, `user_id=${auditUnknown?.user_id}, actor=${auditUnknown?.actor_username}`);
    check('C4. audit: details.reason = unknown_user', detailText(auditUnknown, 'reason') === 'unknown_user', `reason=${detailText(auditUnknown, 'reason')}`);
    check('C5. audit: entity_type=user, outcome=failure, ip & user-agent terisi', auditUnknown?.entity_type === 'user' && auditUnknown?.outcome === 'failure' && (auditUnknown?.ip_address ?? null) !== null && (auditUnknown?.user_agent ?? null) !== null, `entity=${auditUnknown?.entity_type}, ip=${auditUnknown?.ip_address}`);

    // ---- D. Login gagal: password salah ----
    const failPassword = await postLogin(FIXTURE_USER.username, `salah-${randomBytes(9).toString('hex')}`);
    check('D1. login password salah → 401 dengan pesan sama', failPassword.status === 401 && obj(failPassword.body).error === SAFE_401, `status=${failPassword.status}`);

    const auditWrongPassword = await findAudit(`action = 'login' AND outcome = 'failure' AND actor_username = $1 AND user_id = $2`, [FIXTURE_USER.username, fixtureId]);
    check('D2. audit: login gagal (password salah) tercatat + user_id terisi', auditWrongPassword !== undefined, `id=${auditWrongPassword?.id ?? 'tidak ada'}`);
    check('D3. audit: details.reason = bad_password', detailText(auditWrongPassword, 'reason') === 'bad_password', `reason=${detailText(auditWrongPassword, 'reason')}`);
    check('D4. audit: actor_role NULL (jalur kredensial tidak menambah query role)', auditWrongPassword?.actor_role === null, `actor_role=${auditWrongPassword?.actor_role}`);

    // ---- E. Login sukses ----
    const success = await postLogin(FIXTURE_USER.username, fixturePassword, { 'user-agent': TEST_AGENT });
    check('E1. login sukses → 200 + cookie session', success.status === 200 && sessionCookie(success) !== null, `status=${success.status}`);
    cookie = sessionCookie(success);
    check('E2. respons login tetap tanpa password_hash', !success.raw.includes('password_hash'), `raw=${success.raw.slice(0, 120)}`);

    if (cookie) {
      const me = await callApi('/api/auth/me', { cookie });
      check('E3. perilaku lama utuh: GET /api/auth/me → 200', me.status === 200, `status=${me.status}`);
    }

    const auditSuccess = await findAudit(`action = 'login' AND outcome = 'success' AND actor_username = $1`, [FIXTURE_USER.username]);
    check('E4. audit: login sukses tercatat (outcome=success)', auditSuccess?.outcome === 'success', `outcome=${auditSuccess?.outcome}`);
    check('E5. audit: user_id & entity_id = id user, actor_username terisi', auditSuccess?.user_id === fixtureId && auditSuccess?.entity_type === 'user' && auditSuccess?.entity_id === fixtureId && auditSuccess?.actor_username === FIXTURE_USER.username, `user_id=${auditSuccess?.user_id}, entity=${auditSuccess?.entity_type}/${auditSuccess?.entity_id}`);
    check('E6. audit: actor_role = petugas (snapshot identitas)', auditSuccess?.actor_role === FIXTURE_USER.role, `actor_role=${auditSuccess?.actor_role}`);
    check('E7. audit: user_agent = header yang dikirim, ip terisi', auditSuccess?.user_agent === TEST_AGENT && (auditSuccess?.ip_address ?? null) !== null, `ua=${auditSuccess?.user_agent}, ip=${auditSuccess?.ip_address}`);
    check('E8. audit: description & created_at terisi', auditSuccess?.description === 'Login berhasil.' && auditSuccess?.created_at instanceof Date, `desc=${auditSuccess?.description}`);

    const lastLogin = await pool.query<{ last_login_at: Date | null }>('SELECT last_login_at FROM users WHERE id = $1', [fixtureId]);
    check('E9. perilaku lama utuh: last_login_at terisi oleh login', lastLogin.rows[0]?.last_login_at instanceof Date, `last_login_at=${lastLogin.rows[0]?.last_login_at ? 'terisi' : 'kosong'}`);

    // ---- F. Logout ----
    if (cookie) {
      const logout = await callApi('/api/auth/logout', { method: 'POST', cookie });
      check('F1. logout → 200 status ok', logout.status === 200 && obj(logout.body).status === 'ok', `status=${logout.status}`);

      const meAfter = await callApi('/api/auth/me', { cookie });
      check('F2. perilaku lama utuh: session hancur → /me 401', meAfter.status === 401, `status=${meAfter.status}`);

      const auditLogout = await findAudit(`action = 'logout' AND outcome = 'success' AND actor_username = $1`, [FIXTURE_USER.username]);
      check('F3. audit: logout tercatat (outcome=success)', auditLogout !== undefined, `id=${auditLogout?.id ?? 'tidak ada'}`);
      check('F4. audit: snapshot user_id, actor_username, actor_role terisi', auditLogout?.user_id === fixtureId && auditLogout?.actor_username === FIXTURE_USER.username && auditLogout?.actor_role === FIXTURE_USER.role, `user_id=${auditLogout?.user_id}, role=${auditLogout?.actor_role}`);
      check('F5. audit: entity=user/id, description logout', auditLogout?.entity_type === 'user' && auditLogout?.entity_id === fixtureId && auditLogout?.description === 'Logout berhasil.', `entity=${auditLogout?.entity_type}/${auditLogout?.entity_id}`);
    } else {
      check('F1. logout → 200 status ok', false, 'cookie tidak tersedia');
      check('F2. perilaku lama utuh: session hancur → /me 401', false, 'cookie tidak tersedia');
      check('F3. audit: logout tercatat (outcome=success)', false, 'cookie tidak tersedia');
      check('F4. audit: snapshot user_id, actor_username, actor_role terisi', false, 'cookie tidak tersedia');
      check('F5. audit: entity=user/id, description logout', false, 'cookie tidak tersedia');
    }

    // ---- G. Login dengan body tidak valid → 400, tetap dicatat ----
    const invalidBody = await callApi('/api/auth/login', { method: 'POST', payload: { username: INVALID_USER } });
    check('G1. login tanpa password → 400 dengan pesan lama', invalidBody.status === 400 && obj(invalidBody.body).error === SAFE_400, `status=${invalidBody.status}`);

    const auditInvalid = await findAudit(`action = 'login' AND outcome = 'failure' AND details->>'reason' = 'invalid_request'`);
    check('G2. audit: login body tidak valid tercatat (outcome=failure)', auditInvalid !== undefined, `id=${auditInvalid?.id ?? 'tidak ada'}`);
    check('G3. audit: username yang dicoba tersimpan, tanpa password', auditInvalid?.actor_username === INVALID_USER && !((auditInvalid?.description ?? '').includes('password')), `actor=${auditInvalid?.actor_username}`);

    // ---- H. Logout tanpa session TIDAK dicatat (anti-flood) ----
    const ownBefore = await countOwnAudit();
    const anonLogout = await callApi('/api/auth/logout', { method: 'POST' });
    const ownAfter = await countOwnAudit();
    check('H1. logout anonim tetap 200 (perilaku lama)', anonLogout.status === 200, `status=${anonLogout.status}`);
    check('H2. logout anonim TIDAK menambah baris audit', ownBefore === ownAfter, `sebelum=${ownBefore}, sesudah=${ownAfter}`);

    // ---- I. User dihapus: logout tetap 200, audit tetap tersimpan ----
    const loginDeleted = await postLogin(DELETED_USER.username, deletedPassword);
    cookieDeleted = sessionCookie(loginDeleted);
    check('I1. login user fixture ke-2 → 200 + cookie', loginDeleted.status === 200 && cookieDeleted !== null, `status=${loginDeleted.status}`);

    const auditLoginDeleted = await findAudit(`action = 'login' AND outcome = 'success' AND actor_username = $1`, [DELETED_USER.username]);
    check('I2. audit: baris login user ke-2 tersimpan', auditLoginDeleted !== undefined, `id=${auditLoginDeleted?.id ?? 'tidak ada'}`);

    await pool.query('DELETE FROM users WHERE username = $1', [DELETED_USER.username]);
    const stillExists = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM users WHERE username = $1', [DELETED_USER.username]);
    check('I3. user fixture ke-2 dihapus (HANYA fixture, bukan data pengguna lain)', Number(stillExists.rows[0]?.n) === 0);

    if (cookieDeleted) {
      const logoutDeleted = await callApi('/api/auth/logout', { method: 'POST', cookie: cookieDeleted });
      check('I4. logout SESUDAH user dihapus → 200 (FK SET NULL, bukan RESTRICT)', logoutDeleted.status === 200, `status=${logoutDeleted.status}`);

      const auditAfterDelete = await findAudit(`action = 'logout' AND user_id IS NULL AND details->>'session_user_id' = $1`, [String(deletedUserId)]);
      check('I5. audit: logout user terhapus tetap tercatat (user_id NULL, session_user_id tersimpan)', auditAfterDelete !== undefined, `id=${auditAfterDelete?.id ?? 'tidak ada'}`);
      check('I6. audit: actor_username NULL + details.session_user_id = id lama', (auditAfterDelete?.actor_username ?? null) === null && detailText(auditAfterDelete, 'session_user_id') === String(deletedUserId), `session_user_id=${detailText(auditAfterDelete, 'session_user_id')}`);

      const loginRowAfterDelete = await findAudit(`action = 'login' AND outcome = 'success' AND actor_username = $1`, [DELETED_USER.username]);
      check('I7. FK SET NULL: baris audit login → user_id NULL, actor_username snapshot tetap', loginRowAfterDelete?.user_id === null && loginRowAfterDelete?.actor_username === DELETED_USER.username, `user_id=${loginRowAfterDelete?.user_id}, actor=${loginRowAfterDelete?.actor_username}`);
    } else {
      check('I4. logout SESUDAH user dihapus → 200 (FK SET NULL, bukan RESTRICT)', false, 'cookie tidak tersedia');
      check('I5. audit: logout user terhapus tetap tercatat (user_id NULL, session_user_id tersimpan)', false, 'cookie tidak tersedia');
      check('I6. audit: actor_username NULL + details.session_user_id = id lama', false, 'cookie tidak tersedia');
      check('I7. FK SET NULL: baris audit login → user_id NULL, actor_username snapshot tetap', false, 'cookie tidak tersedia');
    }

    // ---- J. recordAudit tidak pernah melempar (kegagalan tulis audit) ----
    console.log('(catatan: satu baris "[audit] Gagal menulis audit log" di bawah ini adalah BUKTI yang diharapkan)');
    const unitBefore = await countOwnAudit();
    let throwBadOutcome = false;
    try {
      // Dilanggar disengaja: meniru INSERT yang ditolak database
      // (mis. vocabulary outcome berubah) tanpa menyentuh schema.
      await recordAudit(fakeRequest('127.0.0.1'), {
        action: 'login',
        outcome: 'ngawur' as unknown as AuditOutcome,
        actorUsername: UNIT_USER,
        description: 'Unit: outcome tidak sah.',
        details: null,
      });
    } catch {
      throwBadOutcome = true;
    }
    const unitAfterBadOutcome = await countOwnAudit();
    check('J1. recordAudit TIDAK melempar walau INSERT ditolak database', throwBadOutcome === false);
    check('J2. baris gagal tidak tertulis (tidak ada sisa parsial)', unitAfterBadOutcome === unitBefore, `sebelum=${unitBefore}, sesudah=${unitAfterBadOutcome}`);

    let throwBadIp = false;
    try {
      await recordAudit(fakeRequest('999.999.999.999'), {
        action: 'login',
        outcome: 'failure',
        actorUsername: UNIT_USER,
        description: 'Unit: ip tidak valid.',
        details: { reason: 'unit_invalid_ip' },
      });
    } catch {
      throwBadIp = true;
    }
    const auditBadIp = await findAudit(`details->>'reason' = 'unit_invalid_ip'`);
    check('J3. recordAudit TIDAK melempar walau ip tidak valid', throwBadIp === false);
    check('J4. baris audit tetap tersimpan dengan ip_address NULL (bukan gagal)', auditBadIp !== undefined && auditBadIp.ip_address === null, `ip=${auditBadIp?.ip_address}`);
    check('J5. snapshot identitas tetap terisi walau ip NULL', auditBadIp?.actor_username === UNIT_USER, `actor=${auditBadIp?.actor_username}`);

    // ---- K. Kerahasiaan & struktur semua baris audit milik tes ----
    const ownRows = await pool.query<AuditRow>(
      'SELECT * FROM audit_logs WHERE id > $1 ORDER BY id',
      [auditAtStart],
    );
    const blob = JSON.stringify(ownRows.rows);
    check('K1. ada baris audit tersimpan untuk diperiksa', ownRows.rows.length > 0, `baris=${ownRows.rows.length}`);
    check('K2. password mentah TIDAK ada di baris audit manapun', !blob.includes(fixturePassword) && !blob.includes(deletedPassword), `dicek=${ownRows.rows.length} baris`);
    check('K3. password_hash TIDAK ada di baris audit manapun', !blob.includes(fixtureHash), `hash dicek=${fixtureHash.length} karakter (tidak dicetak)`);
    const sidValue = cookie ? cookie.replace('siarsip.sid=', '') : '';
    check('K4. nilai cookie session TIDAK ada di baris audit manapun', sidValue.length > 0 ? !blob.includes(sidValue) : false, `dicek=${sidValue.length} karakter (tidak dicetak)`);
    check('K5. respons login/logout TIDAK membocorkan password_hash', !blob.includes('password_hash'), 'string literal password_hash tidak muncul');

    const badDetailKeys = ownRows.rows.flatMap((row) =>
      FORBIDDEN_DETAIL_KEYS.filter((key) => row.details !== null && key in row.details),
    );
    check('K6. details tidak memuat kunci kredensial apa pun', badDetailKeys.length === 0, badDetailKeys.length ? `kunci terlarang: ${badDetailKeys.join(', ')}` : `dicek ${ownRows.rows.length} baris`);

    const badOutcome = ownRows.rows.filter((row) => !VALID_OUTCOMES.includes(row.outcome));
    const badShape = ownRows.rows.filter((row) => row.action === '' || row.created_at === null || row.action.length > 50);
    check('K7. struktur: semua baris outcome valid (sesuai ck_audit_logs_outcome)', badOutcome.length === 0, `baris invalid=${badOutcome.length}`);
    check('K8. struktur: semua baris punya action & created_at, action <= varchar(50)', badShape.length === 0, `baris invalid=${badShape.length}`);

    const actions = ownRows.rows.map((row) => `${row.action}/${row.outcome}`).sort();
    const hasLoginSuccess = ownRows.rows.some((row) => row.action === 'login' && row.outcome === 'success');
    const hasLoginFailure = ownRows.rows.some((row) => row.action === 'login' && row.outcome === 'failure');
    const hasLogout = ownRows.rows.some((row) => row.action === 'logout' && row.outcome === 'success');
    check('K9. ketiga peristiwa tercatat: login sukses, login gagal, logout', hasLoginSuccess && hasLoginFailure && hasLogout, `aksi=${actions.join(', ')}`);
  } finally {
    // ---- Cleanup HANYA data milik tes (prefix 'audit-tmp-' + window id) ----
    let cleanupAuditOk = true;
    try {
      // Baris logout milik user yang baris user-nya sudah dihapus memakai
      // actor_username NULL (FK SET NULL) → dijangkau lewat details.session_user_id
      // milik fixture ini saja, bukan semua baris.
      const deletedIds = /^\d+$/.test(deletedUserId) ? [deletedUserId] : [];
      await pool.query(
        `DELETE FROM audit_logs
          WHERE id > $1
            AND ( actor_username LIKE $2
                  OR ( details->>'session_user_id' IS NOT NULL
                       AND details->>'session_user_id' = ANY($3::text[]) ) )`,
        [auditAtStart, `${PREFIX}%`, deletedIds],
      );
    } catch {
      cleanupAuditOk = false;
    }
    check('cleanup: baris audit milik tes dihapus', cleanupAuditOk);

    for (const [key, value] of [['petugas', cookie], ['dihapus', cookieDeleted]] as const) {
      if (!value) continue;
      try {
        await callApi('/api/auth/logout', { method: 'POST', cookie: value });
      } catch {
        console.log(`catatan: logout best-effort "${key}" tidak berhasil`);
      }
    }

    let cleanupUserOk = true;
    try {
      await pool.query('DELETE FROM users WHERE username LIKE $1', [`${PREFIX}%`]);
    } catch {
      cleanupUserOk = false;
    }
    check('cleanup: user fixture (prefix audit-tmp-) dihapus', cleanupUserOk);
    console.log('(cleanup selesai: baris audit milik tes + user fixture + session tes; data pengguna lain tidak disentuh)');
  }

  // ---- Kondisi database akhir: data pengguna & data bisnis utuh ----
  const usersEnd = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM users')).rows[0]?.n);
  const rolesEnd = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM roles')).rows[0]?.n);
  const suratEnd = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM surat_masuk')).rows[0]?.n);
  const disposisiEnd = Number((await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM disposisi')).rows[0]?.n);
  const deletedIdsEnd = /^\d+$/.test(deletedUserId) ? [deletedUserId] : [];
  const auditOwnEnd = Number((await pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM audit_logs
      WHERE id > $1
        AND ( actor_username LIKE $2
              OR ( details->>'session_user_id' IS NOT NULL
                   AND details->>'session_user_id' = ANY($3::text[]) ) )`,
    [auditAtStart, `${PREFIX}%`, deletedIdsEnd],
  )).rows[0]?.n);
  const auditTotalEnd = await countAllAudit();
  const migrationsEnd = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM schema_migrations');

  check('L1. DB akhir: jumlah users kembali seperti awal', usersEnd === usersBaseline, `awal=${usersBaseline}, akhir=${usersEnd}`);
  check('L2. DB akhir: roles = 3', rolesEnd === rolesBaseline && rolesEnd === 3, `awal=${rolesBaseline}, akhir=${rolesEnd}`);
  check('L3. DB akhir: tidak ada baris audit milik tes tersisa', auditOwnEnd === 0, `sisa=${auditOwnEnd}`);
  check('L4. DB akhir: total audit_logs kembali seperti awal', auditTotalEnd === auditBaseline, `awal=${auditBaseline}, akhir=${auditTotalEnd}`);
  check('L5. DB akhir: surat_masuk & disposisi tidak berubah', suratEnd === suratBaseline && disposisiEnd === disposisiBaseline, `surat=${suratBaseline}→${suratEnd}, disposisi=${disposisiBaseline}→${disposisiEnd}`);
  check('L6. DB akhir: migration >= 6 (001-006 tetap terpasang)', Number(migrationsEnd.rows[0]?.n) >= 6, `migrations=${migrationsEnd.rows[0]?.n}`);

  console.log(`\nRingkasan: ${passed} PASS, ${failed} FAIL`);
  if (failed > 0) process.exitCode = 1;
}

// Baseline disimpan di level modul agar tetap terbaca setelah blok finally.
let usersBaseline = 0;
let rolesBaseline = 0;
let suratBaseline = 0;
let disposisiBaseline = 0;
let auditBaseline = 0;

main()
  .then(async () => {
    await closePool();
  })
  .catch(async (err: unknown) => {
    const code = (err as { code?: unknown } | undefined)?.code;
    const name = err instanceof Error ? err.name : 'UnknownError';
    const message = err instanceof Error ? err.message.slice(0, 300) : '(tanpa pesan)';
    console.error(`[2h2-test] Gagal (kode: ${typeof code === 'string' ? code : 'unknown'}, tipe: ${name}): ${message}`);
    try {
      await closePool();
    } catch {
      // abaikan
    }
    process.exitCode = 1;
  });
