import { requireTestDatabase } from './testDbGuard';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { Header } from '../../../src/components/Header';
import { AuditLogTable, AuditLogView } from '../../../src/components/AuditLogView';
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_OUTCOME_LABELS,
  EMPTY_AUDIT_FILTERS,
  buildAuditLogQuery,
  type AuditLogFilters,
} from '../../../src/lib/audit';
import type { AuditLogItem, AuthUser } from '../../../src/types';
import { hashPassword } from '../auth/password';
import { closePool, getPool } from '../db/pool';

/**
 * Integration test Phase 2H-5: UI AUDIT LOG — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   1. (Opsional, untuk cek bundle & bagian B) npm run build, lalu start
 *      server dengan kode terbaru — default port 3001, opsi:
 *      AUDIT_TEST_BASE_URL (default http://127.0.0.1:3001).
 *   2. npm run test:audit-2h5
 *
 * Bagian A (statis) berjalan TANPA server: me-render komponen React asli
 * via renderToStaticMarkup (server-side render) — memverifikasi menu Audit
 * Log HANYA tampil untuk admin di UI, struktur filter/tabel/badge, dan
 * `buildAuditLogQuery` (satu-satunya penyusun query di UI) menghasilkan
 * parameter persis kontrak GET /api/audit-logs.
 *
 * Bagian B (kontrak API) memakai query yang DIBANGUN buildAuditLogQuery —
 * identik dengan yang dikirim halaman Audit Log — terhadap instance uji:
 * admin 200 + bentuk respons; filter & pagination server-side; petugas/
 * pimpinan 403 (menu tersembunyi BUKAN keamanan — backend otoritas);
 * anonim 401; membaca TIDAK menulis baris audit.
 *
 * PERINGATAN rate limit: bagian B memakai maksimal 4 POST /api/auth/login
 * (3 sukses + 1 gagal; server default 10 / 900 detik / IP per proses).
 * Jalankan suite bergiliran bila berbagi proses server dengan suite lain.
 *
 * Data uji: fixture user prefix 'audit-2h5-tmp-' dibuat & dihapus oleh
 * suite. Baris audit timbul dari perilaku normal (login, login gagal,
 * penolakan RBAC dengan body kosong — TANPA data bisnis dibuat). Cleanup di
 * blok finally: logout → hapus baris audit milik tes → hapus user fixture.
 * Password tidak pernah dicetak. TIDAK ada data arsip pengguna yang
 * disentuh; migrasi tidak ditambah; backend 2H-4 tidak diubah.
 */

const BASE = process.env.AUDIT_TEST_BASE_URL ?? 'http://127.0.0.1:3001';
const PREFIX = 'audit-2h5-tmp-';
const ADMIN = { username: `${PREFIX}admin`, role: 'admin', fullName: 'Audit 2H-5 Admin' };
const PETUGAS = { username: `${PREFIX}petugas`, role: 'petugas', fullName: 'Audit 2H-5 Petugas' };
const PIMPINAN = { username: `${PREFIX}pimpinan`, role: 'pimpinan', fullName: 'Audit 2H-5 Pimpinan' };
const UNKNOWN_USER = `${PREFIX}tidak-ada`;
const TEST_AGENT = 'SI-ARSIP-Audit2h5Test/1.0';

const SAFE_401 = 'Belum login.';
const SAFE_403 = 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';

/** 12 aksi server (AuditAction di server/src/audit/audit.ts) — lewat = konsisten. */
const SERVER_ACTIONS_EXPECTED = [
  'login', 'logout',
  'surat_masuk.create', 'surat_masuk.update', 'surat_masuk.delete',
  'surat_keluar.create', 'surat_keluar.update', 'surat_keluar.delete',
  'document.upload', 'document.delete',
  'disposisi.create', 'disposisi.status_update',
].sort();

const EXPECTED_COLUMNS = [
  'action', 'actor_role', 'actor_username', 'created_at', 'description',
  'details', 'entity_id', 'entity_type', 'id', 'ip_address', 'outcome',
  'user_agent', 'user_id',
].sort();

const FORBIDDEN_SUBSTRINGS = ['password_hash', 'siarsip.sid=', 'postgres://', 'Bearer '];

// Baseline disimpan di level modul agar terbaca setelah blok finally.
let usersBaseline = 0;
let migrationsBaseline = 0;

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
}

function obj(body: unknown): Record<string, unknown> {
  return (body ?? {}) as Record<string, unknown>;
}

function arr(body: unknown): unknown[] {
  return Array.isArray(body) ? body : [];
}

// ---------------------------------------------------------------------------
// Bagian A — render statis komponen React ASLI (tanpa server/browser)
// ---------------------------------------------------------------------------

const DUMMY_USER_ADMIN: AuthUser = { id: 1, username: 'admin', full_name: 'Admin Kantor', role: 'admin' };
const DUMMY_USER_PETUGAS: AuthUser = { id: 2, username: 'petugas', full_name: 'Petugas Arsip', role: 'petugas' };
const DUMMY_USER_PIMPINAN: AuthUser = { id: 3, username: 'pimpinan', full_name: 'Pimpinan', role: 'pimpinan' };

function renderHeader(user: AuthUser | null, activeView: 'surat' | 'audit'): string {
  return renderToStaticMarkup(
    <Header
      activeTab="semua"
      setActiveTab={() => {}}
      activeView={activeView}
      setActiveView={() => {}}
      items={[]}
      masukCount={0}
      keluarCount={0}
      nonTteCount={0}
      canWrite={false}
      user={user}
      onLogout={() => {}}
      onOpenTambahModal={() => {}}
      onOpenRancanganModal={() => {}}
    />,
  );
}

function partA(): void {
  const htmlAdmin = renderHeader(DUMMY_USER_ADMIN, 'surat');
  const htmlPetugas = renderHeader(DUMMY_USER_PETUGAS, 'surat');
  const htmlPimpinan = renderHeader(DUMMY_USER_PIMPINAN, 'surat');
  const htmlAnonim = renderHeader(null, 'surat');

  check('A1. menu Audit Log tampil untuk admin', htmlAdmin.includes('tab-audit-log') && htmlAdmin.includes('Audit Log'));
  check('A2. menu Audit Log TIDAK tampil untuk petugas', !htmlPetugas.includes('tab-audit-log'));
  check('A3. menu Audit Log TIDAK tampil untuk pimpinan', !htmlPimpinan.includes('tab-audit-log'));
  check('A4. menu Audit Log TIDAK tampil tanpa login', !htmlAnonim.includes('tab-audit-log'));

  const htmlAuditActive = renderHeader(DUMMY_USER_ADMIN, 'audit');
  const htmlSuratActive = renderHeader(DUMMY_USER_ADMIN, 'surat');
  const tabSegment = htmlAuditActive.slice(
    Math.max(0, htmlAuditActive.indexOf('tab-audit-log') - 400),
    htmlAuditActive.indexOf('tab-audit-log') + 400,
  );
  check('A5. tab audit menandai state aktif (bg-amber-600) saat view audit', tabSegment.includes('bg-amber-600'));
  // Catatan: bg-slate-900 juga dipakai banner atas header — assertion diperiksa
  // pada segmen tombol tab "semua surat", bukan seluruh header.
  const semuaTabSegment = htmlAuditActive.slice(
    htmlAuditActive.indexOf('tab-semua-surat'),
    htmlAuditActive.indexOf('tab-semua-surat') + 300,
  );
  const semuaTabSegmentAktif = htmlSuratActive.slice(
    htmlSuratActive.indexOf('tab-semua-surat'),
    htmlSuratActive.indexOf('tab-semua-surat') + 300,
  );
  check(
    'A6. tab surat tidak menandai state aktif saat view audit',
    !semuaTabSegment.includes('bg-slate-900') && semuaTabSegmentAktif.includes('bg-slate-900'),
    'tab "semua surat" netral di view audit, tetap aktif di view surat',
  );
  check('A7. tab surat aktif normal di view surat (regresi styling)', htmlSuratActive.includes('bg-slate-900'));

  // Halaman AuditLogView pada render awal (loading) — kontrol filter & tombol ada.
  const htmlView = renderToStaticMarkup(<AuditLogView onSessionExpired={() => {}} />);
  check('A8. halaman Audit Log memuat judul & deskripsi', htmlView.includes('Audit Log Sistem') && htmlView.includes('Riwayat aktivitas'));
  check(
    'A9. kontrol filter lengkap: action, outcome, actor, dari, sampai',
    htmlView.includes('select-audit-action') && htmlView.includes('select-audit-outcome')
      && htmlView.includes('input-audit-actor') && htmlView.includes('input-audit-dari')
      && htmlView.includes('input-audit-sampai'),
  );
  check('A10. tombol Terapkan Filter & Reset Filter ada', htmlView.includes('btn-audit-apply') && htmlView.includes('btn-audit-reset'));
  check('A11. state loading ditampilkan pada render awal', htmlView.includes('Memuat riwayat aktivitas'));
  check(
    'A12. filter outcome menawarkan persis success/failure/denied',
    htmlView.includes('value="success"') && htmlView.includes('value="failure"') && htmlView.includes('value="denied"'),
  );

  // Tabel: 7 kolom + badge teks (bukan warna saja) + isi baris.
  const rows: AuditLogItem[] = [
    {
      id: 1, user_id: 1, action: 'surat_masuk.create', entity_type: 'surat_masuk', entity_id: 42,
      description: 'Membuat surat masuk baru', ip_address: '192.168.1.7', user_agent: TEST_AGENT,
      created_at: '2026-10-09T08:15:00.000Z', actor_username: 'admin', actor_role: 'admin',
      outcome: 'success', details: null,
    },
    {
      id: 2, user_id: 2, action: 'login', entity_type: 'user', entity_id: 9,
      description: null, ip_address: '192.168.1.9', user_agent: TEST_AGENT,
      created_at: '2026-10-09T08:20:00.000Z', actor_username: 'petugas', actor_role: 'petugas',
      outcome: 'failure', details: null,
    },
    {
      id: 3, user_id: null, action: 'surat_keluar.delete', entity_type: null, entity_id: null,
      description: 'Ditolak: bukan admin', ip_address: null, user_agent: null,
      created_at: '2026-10-09T08:25:00.000Z', actor_username: null, actor_role: null,
      outcome: 'denied', details: null,
    },
  ];
  const htmlTable = renderToStaticMarkup(<AuditLogTable rows={rows} />);
  const kolomTabel = ['Waktu', 'Pengguna', 'Peran', 'Aktivitas', 'Entitas', 'Hasil', 'Alamat IP'];
  check('A13. tabel memuat persis 7 kolom yang diminta', kolomTabel.every((k) => htmlTable.includes(`>${k}</th>`)), kolomTabel.filter((k) => !htmlTable.includes(k)).join(',') || 'semua ada');
  check(
    'A14. badge hasil memakai TEKS Berhasil/Gagal/Ditolak (bukan warna saja)',
    htmlTable.includes('Berhasil') && htmlTable.includes('Gagal') && htmlTable.includes('Ditolak')
      && (htmlTable.match(/<svg/g) ?? []).length >= 3,
  );
  check(
    'A15. isi baris tampil: username, peran, aksi, deskripsi, entitas, IP',
    htmlTable.includes('admin') && htmlTable.includes('petugas') && htmlTable.includes('surat_masuk.create')
      && htmlTable.includes('Membuat surat masuk baru') && htmlTable.includes('surat_masuk #42')
      && htmlTable.includes('192.168.1.7'),
  );
  check('A16. nilai null tampil sebagai strip (—)', htmlTable.includes('—'));

  // buildAuditLogQuery = SATU penyusun query UI — kontrak harus persis.
  const qDefault = buildAuditLogQuery(EMPTY_AUDIT_FILTERS, 1);
  check('A17. query default = page=1&limit=20 (pagination server-side)', qDefault === 'page=1&limit=20', qDefault);

  const semuaFilter: AuditLogFilters = {
    action: 'surat_masuk.create', outcome: 'denied', actor: '  admin  ',
    dari: '2026-10-01', sampai: '2026-10-09',
  };
  const qFull = new URLSearchParams(buildAuditLogQuery(semuaFilter, 3, 50));
  check(
    'A18. query memuat action, outcome, actor (trim), dari, sampai, page, limit',
    qFull.get('action') === 'surat_masuk.create' && qFull.get('outcome') === 'denied'
      && qFull.get('actor') === 'admin' && qFull.get('dari') === '2026-10-01'
      && qFull.get('sampai') === '2026-10-09' && qFull.get('page') === '3'
      && qFull.get('limit') === '50',
  );
  const qKosong = new URLSearchParams(buildAuditLogQuery({ ...EMPTY_AUDIT_FILTERS, actor: '   ' }, 1));
  check('A19. actor whitespace-only tidak dikirim', !qKosong.has('actor'), [...qKosong.keys()].join(','));

  // Vocabulary UI konsisten dengan server.
  check(
    'A20. daftar aksi UI = 12 vocabulary AuditAction server',
    AUDIT_ACTION_OPTIONS.length === SERVER_ACTIONS_EXPECTED.length
      && [...AUDIT_ACTION_OPTIONS].sort().join(',') === SERVER_ACTIONS_EXPECTED.join(','),
    [...AUDIT_ACTION_OPTIONS].sort().join(','),
  );
  const outcomeKeys = Object.keys(AUDIT_OUTCOME_LABELS).sort();
  check(
    'A21. label outcome UI = {success, failure, denied} dengan teks non-kosong',
    outcomeKeys.join(',') === 'denied,failure,success'
      && Object.values(AUDIT_OUTCOME_LABELS).every((v) => v.trim().length > 0),
  );

  // Bundle produksi memuat kode halaman audit (fitur ikut ter-build).
  try {
    const distDir = path.resolve(process.cwd(), 'dist');
    const assets = readdirSync(path.join(distDir, 'assets')).filter((f) => f.endsWith('.js'));
    const bundle = assets.map((f) => readFileSync(path.join(distDir, 'assets', f), 'utf8')).join('\n');
    check(
      'A22. bundle produksi (dist) memuat menu & endpoint audit',
      bundle.includes('tab-audit-log') && bundle.includes('/audit-logs?'),
      `assets=${assets.length}`,
    );
  } catch {
    console.log('LEWAT | A22. bundle dist tidak ditemukan — jalankan npm run build untuk cek ini');
  }
}

// ---------------------------------------------------------------------------
// Bagian B — kontrak API memakai query buildAuditLogQuery (perlu instance)
// ---------------------------------------------------------------------------

interface ApiResult {
  status: number;
  headers: Headers;
  raw: string;
  body: unknown;
}

async function callApi(pathname: string, options: { cookie?: string; method?: string; payload?: unknown } = {}): Promise<ApiResult> {
  const headers: Record<string, string> = {};
  if (options.cookie) headers.cookie = options.cookie;
  let body: BodyInit | undefined;
  if (options.payload !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.payload);
  }
  const res = await fetch(`${BASE}${pathname}`, { method: options.method ?? 'GET', headers, body });
  const raw = await res.text();
  let parsed: unknown = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // biarkan sebagai teks
  }
  return { status: res.status, headers: res.headers, raw, body: parsed };
}

function postLogin(username: string, password: string): Promise<ApiResult> {
  return callApi('/api/auth/login', { method: 'POST', payload: { username, password } });
}

/** Cookie session dari Set-Cookie. Nilainya TIDAK pernah dicetak. */
function sessionCookie(res: ApiResult): string | null {
  const match = /siarsip\.sid=([^;]+)/.exec(res.headers.get('set-cookie') ?? '');
  return match ? `siarsip.sid=${match[1]}` : null;
}

async function countTable(table: string): Promise<number> {
  const result = await getPool().query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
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

async function partB(): Promise<void> {
  const health = await callApi('/api/health');
  check('B1. server aktif: GET /api/health = 200', health.status === 200, `status=${health.status}`);
  if (health.status !== 200) {
    console.error(`[2h5-test] Server tidak aktif di ${BASE} — bagian B dihentikan.`);
    process.exitCode = 1;
    return;
  }

  const pool = getPool();
  let adminPassword = '';
  let petugasPassword = '';
  let pimpinanPassword = '';
  let adminCookie: string | null = null;
  let petugasCookie: string | null = null;
  let pimpinanCookie: string | null = null;
  let auditAtStart = 0;

  try {
    // ---- Baseline ----
    const maxId = await pool.query<{ max: string | null }>('SELECT max(id) AS max FROM audit_logs');
    auditAtStart = Number(maxId.rows[0]?.max ?? 0);
    const auditBaseline = await countAllAudit();
    usersBaseline = await countTable('users');
    migrationsBaseline = await countTable('schema_migrations');
    // users BEBAS 0 — di database uji bersih semua user adalah fixture sementara.
    check('B2. baseline tercatat', auditAtStart >= 0 && migrationsBaseline === 6, `audit=${auditBaseline}, users=${usersBaseline}, migrasi=${migrationsBaseline}`);

    // ---- Fixture + login (4 percobaan rate limit: 3 sukses + 1 gagal) ----
    adminPassword = await createFixtureUser(ADMIN.username, ADMIN.role, ADMIN.fullName);
    petugasPassword = await createFixtureUser(PETUGAS.username, PETUGAS.role, PETUGAS.fullName);
    pimpinanPassword = await createFixtureUser(PIMPINAN.username, PIMPINAN.role, PIMPINAN.fullName);

    // Respons disimpan dulu agar status HTTP tiap login bisa dilaporkan
    // pada detail B3. Urutan request TIDAK berubah: 3 login sukses, lalu 1 gagal.
    const resAdmin = await postLogin(ADMIN.username, adminPassword);
    const resPetugas = await postLogin(PETUGAS.username, petugasPassword);
    const resPimpinan = await postLogin(PIMPINAN.username, pimpinanPassword);
    adminCookie = sessionCookie(resAdmin);
    petugasCookie = sessionCookie(resPetugas);
    pimpinanCookie = sessionCookie(resPimpinan);
    const loginGagal = await postLogin(UNKNOWN_USER, 'password-salah-bukan-fixture');

    // Diagnostik kegagalan B3: HANYA status HTTP keempat login + indikator
    // cookie "ya/tidak" per akun. Password, nilai cookie/session ID, dan
    // header autentikasi TIDAK PERNAH dicetak. Bila ada status 429, itu
    // penanda rate limit login (LOGIN_RATE_LIMIT_*), bukan kegagalan autentikasi.
    const cookieYaTidak = (cookie: string | null): string => (cookie !== null ? 'ya' : 'tidak');
    check(
      'B3. tiga user fixture login sukses + 1 gagal (baris audit tercipta)',
      adminCookie !== null && petugasCookie !== null && pimpinanCookie !== null && loginGagal.status === 401,
      `status login: admin=${resAdmin.status}, petugas=${resPetugas.status}, pimpinan=${resPimpinan.status}, gagal=${loginGagal.status}`
        + ` | cookie: admin=${cookieYaTidak(adminCookie)}, petugas=${cookieYaTidak(petugasCookie)}, pimpinan=${cookieYaTidak(pimpinanCookie)}`
        + ' (password & session tidak dicetak)',
    );

    // Penolakan RBAC (body kosong → 403 sebelum validasi, tanpa data bisnis)
    // untuk memunculkan baris outcome=denied pada filter UI.
    const deniedCreate = await callApi('/api/surat-masuk', { method: 'POST', payload: {}, cookie: pimpinanCookie ?? undefined });
    check('B4. pimpinan POST surat-masuk → 403 (baris denied untuk uji filter UI)', deniedCreate.status === 403 && obj(deniedCreate.body).error === SAFE_403, `status=${deniedCreate.status}`);

    // ---- Query UI (buildAuditLogQuery) vs API ----
    const qDefault = buildAuditLogQuery(EMPTY_AUDIT_FILTERS, 1);
    const listAdmin = await callApi(`/api/audit-logs?${qDefault}`, { cookie: adminCookie ?? undefined });
    const pag1 = obj(obj(listAdmin.body).pagination);
    const dbTotal = await countAllAudit();
    check(
      'B5. admin GET dengan query UI default → 200; page=1 limit=20; total = DB',
      listAdmin.status === 200 && pag1.page === 1 && pag1.limit === 20 && pag1.total === dbTotal,
      `status=${listAdmin.status}, total=${pag1.total}, DB=${dbTotal}`,
    );

    const qPage2 = buildAuditLogQuery(EMPTY_AUDIT_FILTERS, 2, 5);
    const page2 = await callApi(`/api/audit-logs?${qPage2}`, { cookie: adminCookie ?? undefined });
    check(
      'B6. pagination via parameter API (page=2&limit=5) diterapkan server',
      page2.status === 200 && obj(obj(page2.body).pagination).page === 2 && obj(obj(page2.body).pagination).limit === 5,
      `status=${page2.status}`,
    );

    const qAction = buildAuditLogQuery({ ...EMPTY_AUDIT_FILTERS, action: 'login' }, 1);
    const fLogin = await callApi(`/api/audit-logs?${qAction}`, { cookie: adminCookie ?? undefined });
    const fLoginRows = arr(obj(fLogin.body).data);
    const dbLogin = await getPool().query<{ n: number }>('SELECT count(*)::int AS n FROM audit_logs WHERE action = $1', ['login']);
    check(
      'B7. filter aksi (action=login) → semua baris login, total = DB',
      fLogin.status === 200 && fLoginRows.length > 0 && fLoginRows.every((r) => obj(r).action === 'login')
        && obj(obj(fLogin.body).pagination).total === Number(dbLogin.rows[0]?.n ?? -1),
      `baris=${fLoginRows.length}`,
    );

    const qOutcome = buildAuditLogQuery({ ...EMPTY_AUDIT_FILTERS, outcome: 'denied' }, 1);
    const fDenied = await callApi(`/api/audit-logs?${qOutcome}`, { cookie: adminCookie ?? undefined });
    const fDeniedRows = arr(obj(fDenied.body).data);
    check(
      'B8. filter hasil (outcome=denied) → semua denied, memuat baris penolakan RBAC',
      fDenied.status === 200 && fDeniedRows.length >= 1 && fDeniedRows.every((r) => obj(r).outcome === 'denied'),
      `baris=${fDeniedRows.length}`,
    );

    const qActor = buildAuditLogQuery({ ...EMPTY_AUDIT_FILTERS, actor: ADMIN.username }, 1);
    const fActor = await callApi(`/api/audit-logs?${qActor}`, { cookie: adminCookie ?? undefined });
    const fActorRows = arr(obj(fActor.body).data);
    check(
      'B9. filter username pelaku (actor) → semua baris milik actor itu',
      fActor.status === 200 && fActorRows.length >= 1
        && fActorRows.every((r) => obj(r).actor_username === ADMIN.username),
      `baris=${fActorRows.length}`,
    );

    // Rentang tanggal: hari baris login admin DARI DATABASE (deterministik
    // walau pergantian tengah malam saat tes).
    const adminLoginRow = await pool.query<{ id: string; d: string }>(
      `SELECT id, to_char(created_at, 'YYYY-MM-DD') AS d
         FROM audit_logs WHERE action = 'login' AND actor_username = $1
        ORDER BY id DESC LIMIT 1`,
      [ADMIN.username],
    );
    const hariBaris = adminLoginRow.rows[0]?.d ?? '';
    const qDate = buildAuditLogQuery({ ...EMPTY_AUDIT_FILTERS, dari: hariBaris, sampai: hariBaris }, 1);
    const fDate = await callApi(`/api/audit-logs?${qDate}`, { cookie: adminCookie ?? undefined });
    const fDateIds = arr(obj(fDate.body).data).map((r) => Number(obj(r).id));
    check(
      'B10. filter rentang tanggal (dari=sampai) memuat baris login admin itu',
      fDate.status === 200 && hariBaris !== '' && fDateIds.includes(Number(adminLoginRow.rows[0]?.id)),
      `hari=${hariBaris}`,
    );

    const qCombo = buildAuditLogQuery(
      { action: 'surat_masuk.create', outcome: 'denied', actor: PIMPINAN.username, dari: '', sampai: '' },
      1,
    );
    const fCombo = await callApi(`/api/audit-logs?${qCombo}`, { cookie: adminCookie ?? undefined });
    check(
      'B11. kombinasi filter (AND) → tepat 1 baris penolakan RBAC',
      fCombo.status === 200 && obj(obj(fCombo.body).pagination).total === 1
        && arr(obj(fCombo.body).data).length === 1,
      `total=${obj(obj(fCombo.body).pagination).total}`,
    );

    // Backend tetap memvalidasi meski UI membatasi pilihan (defense in depth).
    const qInvalid = buildAuditLogQuery({ ...EMPTY_AUDIT_FILTERS, outcome: 'bukan-vocabulary' }, 1);
    const fInvalid = await callApi(`/api/audit-logs?${qInvalid}`, { cookie: adminCookie ?? undefined });
    check('B12. outcome di luar vocabulary → 400 (validasi backend utuh)', fInvalid.status === 400, `status=${fInvalid.status}`);

    // Bentuk respons = kontrak tipe frontend AuditLogItem.
    const firstRow = obj(arr(obj(fLogin.body).data)[0]);
    const cols = Object.keys(firstRow).sort();
    check(
      'B13. bentuk respons = 13 kolom kontrak tipe frontend',
      fLoginRows.length > 0 && cols.join(',') === EXPECTED_COLUMNS.join(','),
      `kolom=${cols.length}`,
    );

    // ---- RBAC: backend otoritas (menu tersembunyi bukan pengamanan) ----
    const denyPetugas = await callApi(`/api/audit-logs?${qDefault}`, { cookie: petugasCookie ?? undefined });
    check('B14. petugas GET (query UI) → 403 pesan persis', denyPetugas.status === 403 && obj(denyPetugas.body).error === SAFE_403, `status=${denyPetugas.status}`);
    const denyPimpinan = await callApi(`/api/audit-logs?${qDefault}`, { cookie: pimpinanCookie ?? undefined });
    check('B15. pimpinan GET (query UI) → 403 pesan persis', denyPimpinan.status === 403 && obj(denyPimpinan.body).error === SAFE_403, `status=${denyPimpinan.status}`);
    const denyAnonim = await callApi(`/api/audit-logs?${qDefault}`);
    check('B16. anonim GET → 401 pesan persis', denyAnonim.status === 401 && obj(denyAnonim.body).error === SAFE_401, `status=${denyAnonim.status}`);

    const totalBeforeReads = await countAllAudit();
    await callApi(`/api/audit-logs?${qDefault}`, { cookie: adminCookie ?? undefined });
    await callApi(`/api/audit-logs?${qActor}`, { cookie: adminCookie ?? undefined });
    check(
      'B17. membaca audit TIDAK PERNAH menulis baris audit baru',
      (await countAllAudit()) === totalBeforeReads,
      `sebelum=${totalBeforeReads}, sesudah=${await countAllAudit()}`,
    );

    const secretScan = [adminPassword, petugasPassword, pimpinanPassword, ...FORBIDDEN_SUBSTRINGS]
      .filter((s) => listAdmin.raw.includes(s) || fActor.raw.includes(s));
    check('B18. respons bebas kredensial (password, hash, sid, URL DB, Bearer)', secretScan.length === 0, `kecocokan=${secretScan.length}`);

    // ---- Regresi: fitur lama tetap berjalan ----
    const meAdmin = await callApi('/api/auth/me', { cookie: adminCookie ?? undefined });
    check('B19. /api/auth/me admin → 200 + role admin', meAdmin.status === 200 && obj(obj(meAdmin.body).user).role === 'admin', `status=${meAdmin.status}`);
    const suratMasuk = await callApi('/api/surat-masuk?limit=1', { cookie: petugasCookie ?? undefined });
    check('B20. GET /api/surat-masuk (fitur lama) tetap 200 untuk petugas', suratMasuk.status === 200, `status=${suratMasuk.status}`);
    const suratKeluar = await callApi('/api/surat-keluar?limit=1', { cookie: petugasCookie ?? undefined });
    check('B21. GET /api/surat-keluar (fitur lama) tetap 200 untuk petugas', suratKeluar.status === 200, `status=${suratKeluar.status}`);
  } finally {
    // ---- Cleanup HANYA data milik tes (prefix 'audit-2h5-tmp-') ----
    for (const [key, value] of [['admin', adminCookie], ['petugas', petugasCookie], ['pimpinan', pimpinanCookie]] as const) {
      if (!value) continue;
      try {
        await callApi('/api/auth/logout', { method: 'POST', cookie: value });
      } catch {
        console.log(`catatan: logout best-effort "${key}" tidak berhasil`);
      }
    }
    try {
      await pool.query('DELETE FROM audit_logs WHERE id > $1 AND actor_username LIKE $2', [auditAtStart, `${PREFIX}%`]);
      check('K1. cleanup: baris audit milik tes dihapus', true);
    } catch {
      check('K1. cleanup: baris audit milik tes dihapus', false);
    }
    try {
      await pool.query('DELETE FROM users WHERE username LIKE $1', [`${PREFIX}%`]);
      check('K2. cleanup: user fixture dihapus', true);
    } catch {
      check('K2. cleanup: user fixture dihapus', false);
    }
    console.log('(cleanup selesai: baris audit milik tes + user fixture + session tes; data pengguna lain tidak disentuh)');
  }

  // ---- Kondisi akhir vs baseline ----
  const usersEnd = await countTable('users');
  const auditEnd = await countAllAudit();
  const auditOwnEnd = await getPool().query<{ n: number }>(
    'SELECT count(*)::int AS n FROM audit_logs WHERE id > $1 AND actor_username LIKE $2',
    [auditAtStart, `${PREFIX}%`],
  );
  const migrationsEnd = await countTable('schema_migrations');

  check('L1. DB akhir: jumlah users kembali seperti awal', usersEnd === usersBaseline, `awal=${usersBaseline}, akhir=${usersEnd}`);
  check('L2. DB akhir: tidak ada baris audit milik tes tersisa', Number(auditOwnEnd.rows[0]?.n ?? -1) === 0, `sisa=${auditOwnEnd.rows[0]?.n}`);
  check('L3. DB akhir: jumlah migrasi tidak berubah (tanpa migrasi baru)', migrationsEnd === migrationsBaseline, `awal=${migrationsBaseline}, akhir=${migrationsEnd}`);
  console.log(`catatan: total audit_logs akhir = ${auditEnd} (termasuk baris milik suite lain bila berjalan paralel)`);
}

async function main(): Promise<void> {
  requireTestDatabase(); // 4A: tolak berjalan tanpa DATABASE_URL uji eksplisit
  partA();
  await partB();
  console.log(`\nRingkasan: ${passed} PASS, ${failed} FAIL`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .then(async () => {
    await closePool();
  })
  .catch(async (err: unknown) => {
    const name = err instanceof Error ? err.name : 'UnknownError';
    const message = err instanceof Error ? err.message.slice(0, 300) : '(tanpa pesan)';
    console.error(`[2h5-test] Gagal (${name}): ${message}`);
    try {
      await closePool();
    } catch {
      // abaikan
    }
    process.exitCode = 1;
  });
