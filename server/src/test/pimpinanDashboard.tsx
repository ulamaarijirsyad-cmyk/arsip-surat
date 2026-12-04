import { requireTestDatabase } from './testDbGuard';
import { randomBytes } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { Header } from '../../../src/components/Header';
import { DashboardPimpinan } from '../../../src/components/DashboardPimpinan';
import type { AuthUser } from '../../../src/types';
import { hashPassword } from '../auth/password';
import { closePool, getPool } from '../db/pool';

/**
 * Integration test Phase 2H-7: DASHBOARD PIMPINAN — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   1. Start server dengan kode terbaru (DATABASE_URL → database UJI)
 *      — default port 3001, opsi: PIMPINAN_DASHBOARD_TEST_BASE_URL
 *      (default http://127.0.0.1:3001).
 *   2. npm run test:pimpinan-dashboard
 *
 * Bagian A (statis) berjalan TANPA server: me-render komponen React asli
 * via renderToStaticMarkup — memverifikasi menu Dashboard HANYA tampil
 * untuk pimpinan di UI, menu Audit Log admin tetap utuh (regresi), dan
 * DashboardPimpinan merender state loading + tombol segarkan.
 *
 * Bagian B/C (kontrak API + akurasi angka) memakai instance uji:
 *   B. anonim 401; admin 200 + bentuk respons; pimpinan 200 + angka sama
 *      dengan admin (agregat global); petugas 403 (role tidak berwenang);
 *      membaca stats TIDAK menulis baris audit (kebijakan 2H-3).
 *   C. akurasi terhadap skema: fixture 1 surat masuk + 2 surat keluar
 *      (1 manual, 1 default 'belum') + 1 disposisi 'menunggu' → tiap angka
 *      naik persis; disposisi → 'selesai' → menunggu kembali baseline;
 *      soft-delete semua fixture → SELURUH angka kembali baseline persis.
 *
 * PERINGATAN rate limit: bagian B/C memakai tepat 3 POST /api/auth/login
 * (semua sukses; server default 10 / 900 detik / IP per proses). Jalankan
 * suite bergiliran bila berbagi proses server dengan suite lain.
 *
 * Data uji: fixture user prefix 'pmdash-tmp-' + surat/disposisi prefix
 * nomor yang sama, dibuat & dihapus oleh suite (via API + pool). Urutan
 * cleanup penting: baris disposisi DIHAPUS lebih dulu — FK
 * disposisi → users adalah ON DELETE RESTRICT. Password dihasilkan acak
 * per-run, tidak pernah dicetak. TIDAK ada migrasi; TIDAK ada data
 * arsip pengguna asli yang disentuh.
 */

const BASE = process.env.PIMPINAN_DASHBOARD_TEST_BASE_URL ?? 'http://127.0.0.1:3001';
const PREFIX = 'pmdash-tmp-';
const ADMIN = { username: `${PREFIX}admin`, fullName: 'Pmdash Admin' };
const PETUGAS = { username: `${PREFIX}petugas`, fullName: 'Pmdash Petugas' };
const PIMPINAN = { username: `${PREFIX}pimpinan`, fullName: 'Pmdash Pimpinan' };

const SAFE_401 = 'Belum login.';
const SAFE_403 = 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';

let passed = 0;
let failed = 0;

/** Cookie sesi suite — dipakai cleanup untuk logout sopan (best-effort). */
let sesiSuite: string[] = [];

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
}

function obj(body: unknown): Record<string, unknown> {
  return (body ?? {}) as Record<string, unknown>;
}

function dataRow(body: unknown): Record<string, unknown> {
  return obj(obj(body).data);
}

interface ApiResponse {
  status: number;
  body: unknown;
  raw: string;
}

async function callApi(
  path: string,
  options: { cookie?: string; method?: string; payload?: unknown } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  if (options.cookie) headers.cookie = options.cookie;
  if (options.payload !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.payload === undefined ? undefined : JSON.stringify(options.payload),
  });
  const raw = await res.text();
  let body: unknown = raw;
  try {
    body = JSON.parse(raw);
  } catch {
    // biarkan sebagai teks bila bukan JSON
  }
  return { status: res.status, body, raw };
}

async function login(username: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (res.status !== 200) {
    throw new Error(`Login "${username}" gagal (HTTP ${res.status}).`);
  }
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = /siarsip\.sid=([^;]+)/.exec(setCookie);
  if (!match) {
    throw new Error(`Login "${username}": cookie session tidak diberikan.`);
  }
  // Nilai session ID tidak pernah dicetak/di-log.
  return `siarsip.sid=${match[1]}`;
}

async function createUser(
  username: string,
  fullName: string,
  role: string,
  password: string,
): Promise<void> {
  const passwordHash = await hashPassword(password);
  const result = await getPool().query(
    `INSERT INTO users (role_id, username, password_hash, full_name, is_active)
     SELECT id, $1, $2, $3, TRUE FROM roles WHERE name = $4`,
    [username, passwordHash, fullName, role],
  );
  if (result.rowCount !== 1) {
    throw new Error(`Gagal membuat fixture user "${username}" (role ${role}).`);
  }
}

// ---------------------------------------------------------------------------
// Bentuk respons GET /api/stats/summary — kontrak yang diverifikasi.
// ---------------------------------------------------------------------------

interface StatsShape {
  surat_masuk: number;
  surat_keluar: number;
  status_tte: { manual: number; elektronik: number; belum: number };
  disposisi_menunggu: number;
}

function isBilanganBulatNonNegatif(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isStatsValid(s: unknown): s is StatsShape {
  const o = obj(s);
  const tte = obj(o.status_tte);
  return (
    isBilanganBulatNonNegatif(o.surat_masuk) &&
    isBilanganBulatNonNegatif(o.surat_keluar) &&
    isBilanganBulatNonNegatif(o.disposisi_menunggu) &&
    isBilanganBulatNonNegatif(tte.manual) &&
    isBilanganBulatNonNegatif(tte.elektronik) &&
    isBilanganBulatNonNegatif(tte.belum)
  );
}

async function readStats(cookie: string): Promise<StatsShape> {
  const res = await callApi('/api/stats/summary', { cookie });
  if (res.status !== 200) {
    throw new Error(`GET /api/stats/summary gagal (HTTP ${res.status}).`);
  }
  return dataRow(res.body) as unknown as StatsShape;
}

function delta(stats: StatsShape, baseline: StatsShape) {
  return {
    masuk: stats.surat_masuk - baseline.surat_masuk,
    keluar: stats.surat_keluar - baseline.surat_keluar,
    manual: stats.status_tte.manual - baseline.status_tte.manual,
    elektronik: stats.status_tte.elektronik - baseline.status_tte.elektronik,
    belum: stats.status_tte.belum - baseline.status_tte.belum,
    menunggu: stats.disposisi_menunggu - baseline.disposisi_menunggu,
  };
}

/** Jumlah baris audit milik fixture suite ini (untuk bukti baca ≠ tulis). */
async function countAuditFixtures(): Promise<number> {
  const r = await getPool().query<{ n: number }>(
    'SELECT count(*)::int AS n FROM audit_logs WHERE actor_username LIKE $1',
    [`${PREFIX}%`],
  );
  return r.rows[0]?.n ?? -1;
}

/** Hapus SEMUA fixture suite (urutan menghormati FK RESTRICT). */
async function purgeFixtures(): Promise<void> {
  const pool = getPool();
  // 1) disposisi pada surat masuk fixture — DIDAHULUKAN (FK RESTRICT ke users).
  await pool.query(
    `DELETE FROM disposisi WHERE surat_masuk_id IN
       (SELECT id FROM surat_masuk WHERE nomor_surat LIKE $1)`,
    [`${PREFIX}%`],
  );
  // 2) baris audit milik fixture.
  await pool.query('DELETE FROM audit_logs WHERE actor_username LIKE $1', [`${PREFIX}%`]);
  // 3) surat fixture (fisik; soft-delete API sebelumnya tidak menghapus baris).
  await pool.query('DELETE FROM surat_masuk WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
  await pool.query('DELETE FROM surat_keluar WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
  // 4) user fixture.
  await pool.query('DELETE FROM users WHERE username LIKE $1', [`${PREFIX}%`]);
}

// ---------------------------------------------------------------------------
// Bagian A — render statis komponen React ASLI (tanpa server)
// ---------------------------------------------------------------------------

const USER_ADMIN: AuthUser = { id: 1, username: 'admin', full_name: 'Admin Kantor', role: 'admin' };
const USER_PETUGAS: AuthUser = { id: 2, username: 'petugas', full_name: 'Petugas', role: 'petugas' };
const USER_PIMPINAN: AuthUser = { id: 3, username: 'pimpinan', full_name: 'Pimpinan', role: 'pimpinan' };

function renderHeader(user: AuthUser | null): string {
  return renderToStaticMarkup(
    <Header
      activeTab="semua"
      setActiveTab={() => {}}
      activeView="surat"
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
  const htmlPimpinan = renderHeader(USER_PIMPINAN);
  const htmlAdmin = renderHeader(USER_ADMIN);
  const htmlPetugas = renderHeader(USER_PETUGAS);
  const htmlAnonim = renderHeader(null);

  check(
    'A1. menu Dashboard tampil untuk pimpinan',
    htmlPimpinan.includes('tab-dashboard-pimpinan') && htmlPimpinan.includes('Dashboard'),
  );
  check('A2. menu Dashboard TIDAK tampil untuk admin', !htmlAdmin.includes('tab-dashboard-pimpinan'));
  check('A3. menu Dashboard TIDAK tampil untuk petugas', !htmlPetugas.includes('tab-dashboard-pimpinan'));
  check('A4. menu Dashboard TIDAK tampil tanpa login', !htmlAnonim.includes('tab-dashboard-pimpinan'));
  // Regresi: perubahan tipe activeView Header tidak boleh merusak gating lama.
  check('A5. menu Audit Log tetap HANYA untuk admin (regresi 2H-5)',
    htmlAdmin.includes('tab-audit-log') && !htmlPimpinan.includes('tab-audit-log') && !htmlPetugas.includes('tab-audit-log'));

  const htmlDashboard = renderToStaticMarkup(
    <DashboardPimpinan onNavigate={() => {}} onSessionExpired={() => {}} />,
  );
  check('A6. DashboardPimpinan render state loading', htmlDashboard.includes('Memuat ringkasan'));
  check('A7. DashboardPimpinan punya tombol segarkan', htmlDashboard.includes('btn-refresh-stats'));
}

// ---------------------------------------------------------------------------
// Bagian B & C — kontrak API + akurasi angka (butuh server + database uji)
// ---------------------------------------------------------------------------

async function partBdanC(): Promise<void> {
  // ---- 0. Server hidup? ----
  const health = await callApi('/api/health');
  if (health.status !== 200) {
    throw new Error(
      `Server uji tidak merespons di ${BASE} (HTTP ${health.status}). ` +
        'Start server dengan kode terbaru + DATABASE_URL database uji terlebih dahulu.',
    );
  }

  // ---- 1. Bersihkan sisa run sebelumnya (jaga-jaga) ----
  await purgeFixtures();

  // ---- 2. Fixture tiga role + login ----
  const pw = `Pm${randomBytes(9).toString('hex')}#1`;
  await createUser(ADMIN.username, ADMIN.fullName, 'admin', pw);
  await createUser(PIMPINAN.username, PIMPINAN.fullName, 'pimpinan', pw);
  await createUser(PETUGAS.username, PETUGAS.fullName, 'petugas', pw);
  const cAdmin = await login(ADMIN.username, pw);
  const cPimpinan = await login(PIMPINAN.username, pw);
  const cPetugas = await login(PETUGAS.username, pw);
  sesiSuite = [cAdmin, cPimpinan, cPetugas];

  // ---- B. Kontrak akses ----
  const anon = await callApi('/api/stats/summary');
  check('B1. anonim 401 (ditolak)', anon.status === 401 && anon.raw.includes(SAFE_401), `status=${anon.status}`);

  const sAdmin = await readStats(cAdmin);
  check('B2. admin 200 + bentuk respons valid', isStatsValid(sAdmin));
  check(
    'B2b. properti persis kontrak (tanpa kejutan)',
    JSON.stringify(Object.keys(sAdmin).sort()) ===
      JSON.stringify(['disposisi_menunggu', 'status_tte', 'surat_keluar', 'surat_masuk']),
    `keys=${Object.keys(sAdmin).join(',')}`,
  );

  const sPimpinan = await readStats(cPimpinan);
  check('B3. pimpinan 200 + bentuk respons valid', isStatsValid(sPimpinan));
  check(
    'B3b. angka pimpinan = angka admin (agregat global)',
    isStatsValid(sPimpinan) && JSON.stringify(sPimpinan) === JSON.stringify(sAdmin),
  );

  const petugas = await callApi('/api/stats/summary', { cookie: cPetugas });
  check('B4. petugas 403 (role tidak berwenang)', petugas.status === 403, `status=${petugas.status}`);
  check('B4b. pesan 403 aman (ROLE_DENIED umum)', petugas.raw.includes(SAFE_403));

  // Baca stats (termasuk penolakan baca) TIDAK menulis baris audit — 2H-3.
  const auditSetelahLogin = await countAuditFixtures();
  await callApi('/api/stats/summary', { cookie: cAdmin });
  await callApi('/api/stats/summary', { cookie: cPimpinan });
  await callApi('/api/stats/summary', { cookie: cPetugas });
  check(
    'B5. membaca stats tidak menulis baris audit (2H-3)',
    (await countAuditFixtures()) === auditSetelahLogin,
    `audit=${auditSetelahLogin} → ${await countAuditFixtures()}`,
  );

  // ---- C. Akurasi angka terhadap skema ----
  const baseline = await readStats(cPimpinan); // dibaca dengan cookie PIMPINAN

  const postSurat = async (path: string, payload: Record<string, unknown>): Promise<number> => {
    const res = await callApi(path, { method: 'POST', cookie: cAdmin, payload });
    if (res.status !== 201) {
      throw new Error(`Fixture POST ${path} gagal (HTTP ${res.status}).`);
    }
    return Number(dataRow(res.body).id);
  };

  const idMasuk = await postSurat('/api/surat-masuk', {
    nomor_surat: `${PREFIX}M1`,
    tanggal_surat: '2026-03-01',
    tanggal_diterima: '2026-03-02',
    asal_instansi: 'Instansi Uji 2H-7',
    perihal: 'Uji akurasi dashboard pimpinan',
    jenis_surat: 'Undangan',
    sifat_surat: 'Biasa',
    penandatangan: 'Kepala Instansi Uji',
    keterangan: 'data test otomatis',
  });
  const idManual = await postSurat('/api/surat-keluar', {
    nomor_surat: `${PREFIX}K1`,
    tanggal_surat: '2026-03-01',
    tanggal_kirim: '2026-03-02',
    tujuan_instansi: 'Instansi Uji 2H-7',
    perihal: 'Uji akurasi dashboard pimpinan (manual)',
    jenis_surat: 'Undangan',
    sifat_surat: 'Biasa',
    penandatangan: 'Kepala Kantor Uji',
    status_tte: 'manual',
    keterangan: 'data test otomatis',
  });
  const idBelum = await postSurat('/api/surat-keluar', {
    nomor_surat: `${PREFIX}K2`,
    tanggal_surat: '2026-03-01',
    tanggal_kirim: '2026-03-02',
    tujuan_instansi: 'Instansi Uji 2H-7',
    perihal: 'Uji akurasi dashboard pimpinan (default belum)',
    jenis_surat: 'Undangan',
    sifat_surat: 'Biasa',
    penandatangan: 'Kepala Kantor Uji',
    // status_tte dihapus → DEFAULT 'belum' skema
    keterangan: 'data test otomatis',
  });

  const postDisposisi = await callApi(`/api/surat-masuk/${idMasuk}/disposisi`, {
    method: 'POST',
    cookie: cAdmin,
    payload: {
      kepada: 'Tim Teknis (uji 2H-7)',
      instruksi: 'Verifikasi angka dashboard',
      catatan: 'Tenggat Jumat',
    },
  });
  if (postDisposisi.status !== 201) {
    throw new Error(`Fixture POST disposisi gagal (HTTP ${postDisposisi.status}).`);
  }
  const idDisposisi = Number(dataRow(postDisposisi.body).id);

  const d1 = delta(await readStats(cPimpinan), baseline);
  check(
    'C1. +1 masuk, +2 keluar, +1 manual, +1 belum, +1 menunggu (elektronik 0)',
    d1.masuk === 1 && d1.keluar === 2 && d1.manual === 1 && d1.belum === 1 &&
      d1.menunggu === 1 && d1.elektronik === 0,
    `delta=${JSON.stringify(d1)}`,
  );

  const setStatus = await callApi(`/api/disposisi/${idDisposisi}/status`, {
    method: 'PUT',
    cookie: cAdmin,
    payload: { status: 'selesai' },
  });
  check('C2. admin PUT status selesai = 200', setStatus.status === 200, `status=${setStatus.status}`);
  const d2 = delta(await readStats(cPimpinan), baseline);
  check(
    "C3. 'selesai' → menunggu kembali baseline, angka lain tetap",
    d2.menunggu === 0 && d2.masuk === 1 && d2.keluar === 2 && d2.manual === 1 && d2.belum === 1,
    `delta=${JSON.stringify(d2)}`,
  );

  // Soft-delete semua surat fixture via API (pembersihan by design) → angka
  // kembali PERSIS baseline: disposisi 'selesai' pada induk terhapus tidak
  // dihitung (JOIN deleted_at IS NULL).
  for (const [path, id] of [
    [`/api/surat-keluar/${idManual}`, idManual],
    [`/api/surat-keluar/${idBelum}`, idBelum],
    [`/api/surat-masuk/${idMasuk}`, idMasuk],
  ] as const) {
    const del = await callApi(path, { method: 'DELETE', cookie: cAdmin });
    if (del.status !== 200) {
      throw new Error(`Cleanup DELETE ${path} gagal (HTTP ${del.status}).`);
    }
    void id;
  }
  const d3 = delta(await readStats(cPimpinan), baseline);
  check(
    'C4. soft-delete fixture → SELURUH angka kembali baseline persis',
    d3.masuk === 0 && d3.keluar === 0 && d3.manual === 0 && d3.elektronik === 0 &&
      d3.belum === 0 && d3.menunggu === 0,
    `delta=${JSON.stringify(d3)}`,
  );
}

// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  requireTestDatabase(); // 4A: tolak berjalan tanpa DATABASE_URL uji eksplisit
  partA(); // render statis — tanpa server, tanpa database

  try {
    await partBdanC();
  } finally {
    // Cleanup selalu berjalan (termasuk saat exception di tengah tes).
    // Logout sopan dulu (best-effort), baru hapus baris fixture.
    for (const cookie of sesiSuite) {
      try {
        await callApi('/api/auth/logout', { cookie, method: 'POST' });
      } catch {
        // kegagalan logout tidak menggagalkan cleanup
      }
    }
    await purgeFixtures();

    // Verifikasi tidak ada sisa fixture (user diperiksa terakhir —
    // setelah disposisi dihapus agar tidak melanggar FK RESTRICT).
    const pool = getPool();
    const [sisaUser, sisaMasuk, sisaKeluar, sisaDisposisi] = await Promise.all([
      pool.query<{ n: number }>('SELECT count(*)::int AS n FROM users WHERE username LIKE $1', [`${PREFIX}%`]),
      pool.query<{ n: number }>('SELECT count(*)::int AS n FROM surat_masuk WHERE nomor_surat LIKE $1', [`${PREFIX}%`]),
      pool.query<{ n: number }>('SELECT count(*)::int AS n FROM surat_keluar WHERE nomor_surat LIKE $1', [`${PREFIX}%`]),
      pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM disposisi WHERE surat_masuk_id IN
           (SELECT id FROM surat_masuk WHERE nomor_surat LIKE $1)`,
        [`${PREFIX}%`],
      ),
    ]);
    check(
      'Z1. tidak ada sisa fixture (user/surat/disposisi)',
      (sisaUser.rows[0]?.n ?? -1) === 0 &&
        (sisaMasuk.rows[0]?.n ?? -1) === 0 &&
        (sisaKeluar.rows[0]?.n ?? -1) === 0 &&
        (sisaDisposisi.rows[0]?.n ?? -1) === 0,
      `user=${sisaUser.rows[0]?.n} masuk=${sisaMasuk.rows[0]?.n} keluar=${sisaKeluar.rows[0]?.n} disposisi=${sisaDisposisi.rows[0]?.n}`,
    );
  }
}

main()
  .then(async () => {
    await closePool();
    console.log(`\nRingkasan: ${passed} PASS, ${failed} FAIL`);
    if (failed > 0) process.exitCode = 1;
  })
  .catch(async (err: unknown) => {
    console.error(`\nGagal: ${err instanceof Error ? err.message : String(err)}`);
    try {
      await purgeFixtures(); // jaring pengaman ekstra bila finally terlewat
    } catch {
      // Abaikan: pool mungkin sudah bermasalah.
    }
    try {
      await closePool();
    } catch {
      // Abaikan.
    }
    process.exitCode = 1;
  });
