import { requireTestDatabase } from './testDbGuard';
import { randomBytes } from 'node:crypto';
import { hashPassword } from '../auth/password';
import { closePool, getPool } from '../db/pool';

/**
 * Integration/API test Phase 2G-1: API Disposisi — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   1. Start server terisolasi (route disposisi selalu aktif, tanpa flag khusus)
 *   2. npm run test:disposisi   (opsional: RBAC_ADMIN_PASSWORD)
 *
 * Cakupan:
 *   1-2  Semua endpoint tanpa login → 401 (pesan aman)
 *   3    Buat surat masuk uji; status_disposisi awal = 'Belum Didisposisi'
 *   4    GET list disposisi surat kosong → 200, data=[] (kondisi kosong)
 *   5    POST admin → 201; dari = session (bukan body), tujuan teks bebas
 *        tersimpan di kepada_teks, to_user_id NULL, status 'menunggu'
 *   6    GET list → urutan kronologis & data cocok
 *   7    Relasi surat: status_disposisi surat → 'Diteruskan ke Seksi/Staf'
 *   8    POST petugas → 403; POST admin → 201 (2H-6)
 *   9    pimpinan: GET 200, POST 403 (pesan aman & persis)
 *   10   Validasi 400 (field wajib kosong, kelebihan panjang, body salah)
 *   11   Relasi surat: id tidak ada → 404; id tidak valid → 400
 *   12   GET /api/disposisi/:id → 200; tidak ada → 404; tidak valid → 400
 *   13   PUT status: 'selesai' → completed_at terisi; 'menunggu' → NULL;
 *        status_disposisi surat hanya 'Selesai Ditindaklanjuti' bila SEMUA
 *        baris selesai; input status tak dikenal → 400; pimpinan → 403
 *   14   Ketahanan teks: karakter quote/injeksi disimpan literal
 *   15   Persistensi: baris terverifikasi langsung ke database (pool)
 *   16   Surat soft-deleted → semua endpoint disposisinya → 404
 *   17   Cleanup & kondisi akhir DB (users=1, baris test=0,
 *        disposisi = baseline awal, migrasi>=6)
 *
 * Fixture: user petugas/pimpinan (+ admin bila tanpa password env) dibuat
 * SEMENTARA dengan password acak, dihapus pada blok finally. Data uji
 * memakai prefix nomor surat 'TEST-2G1-' dan dihapus juga — baris disposisi
 * dihapus SEBELUM surat (FK surat_masuk RESTRICT), baru user fixture.
 * Password tidak pernah dicetak/ditulis ke file.
 */

const BASE = process.env.RBAC_TEST_BASE_URL ?? 'http://127.0.0.1:3001';
const PREFIX = 'TEST-2G1-';

const FIXTURES = [
  { username: 'disp-tmp-petugas', role: 'petugas', fullName: 'Fixture petugas disposisi' },
  { username: 'disp-tmp-pimpinan', role: 'pimpinan', fullName: 'Fixture pimpinan disposisi' },
] as const;
const TMP_ADMIN = { username: 'disp-tmp-admin', role: 'admin', fullName: 'Fixture admin disposisi' } as const;

const SAFE_401 = 'Belum login.';
const SAFE_403 = 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';
const SAFE_404_SURAT = 'Surat masuk tidak ditemukan.';

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
}

interface ApiResponse {
  status: number;
  body: unknown;
  raw: string;
}

async function callApi(
  path: string,
  options: { cookie?: string; method?: string; headers?: Record<string, string>; payload?: unknown } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.cookie) headers.cookie = options.cookie;
  const method = options.method ?? 'GET';
  let body: string | undefined;
  if (options.payload !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.payload);
  }

  const res = await fetch(`${BASE}${path}`, { method, headers, body });
  const raw = await res.text();
  let parsed: unknown = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // biarkan sebagai teks bila bukan JSON
  }
  return { status: res.status, body: parsed, raw };
}

async function login(username: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const raw = await res.text();
  if (res.status !== 200) {
    throw new Error(`Login "${username}" gagal (HTTP ${res.status}).`);
  }
  const match = /siarsip\.sid=([^;]+)/.exec(res.headers.get('set-cookie') ?? '');
  if (!match) {
    throw new Error(`Login "${username}": cookie session tidak diberikan.`);
  }
  return `siarsip.sid=${match[1]}`; // nilai session tidak pernah dicetak
}

function obj(body: unknown): Record<string, unknown> {
  return (body ?? {}) as Record<string, unknown>;
}

function dataRow(body: unknown): Record<string, unknown> {
  return obj(obj(body).data);
}

function dataList(body: unknown): unknown[] {
  const d = obj(body).data;
  return Array.isArray(d) ? d : [];
}

function userIdFromMe(body: unknown): number {
  return Number(obj(obj(body).user).id);
}

function userFullNameFromMe(body: unknown): string {
  return String(obj(obj(body).user).full_name ?? '');
}

function sampleSurat(nomor: string): Record<string, unknown> {
  return {
    nomor_surat: nomor,
    tanggal_surat: '2026-04-01',
    tanggal_diterima: '2026-04-02',
    asal_instansi: 'Instansi Uji Phase 2G-1',
    perihal: 'Uji integrasi API disposisi',
    jenis_surat: 'Undangan',
    sifat_surat: 'Biasa',
    penandatangan: 'Kepala Instansi Uji',
    keterangan: 'data test otomatis',
  };
}

function sampleDisposisi(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kepada: 'Tim Teknis (uji 2G-1)',
    instruksi: 'Rekap data kecamatan dan siapkan draft balasan',
    catatan: 'Tenggat Jumat',
    ...overrides,
  };
}

async function createFixtureUser(
  pool: ReturnType<typeof getPool>,
  username: string,
  role: string,
  fullName: string,
): Promise<string> {
  const password = randomBytes(18).toString('base64url');
  const passwordHash = await hashPassword(password);
  const result = await pool.query(
    `INSERT INTO users (role_id, username, password_hash, full_name, is_active)
     SELECT id, $1, $2, $3, TRUE FROM roles WHERE name = $4`,
    [username, passwordHash, fullName, role],
  );
  if (result.rowCount !== 1) {
    throw new Error(`Gagal membuat fixture user "${username}" (role ${role}).`);
  }
  return password;
}

async function main(): Promise<void> {
  requireTestDatabase(); // 4A: tolak berjalan tanpa DATABASE_URL uji eksplisit
  const health = await callApi('/api/health');
  check('server aktif: GET /api/health = 200', health.status === 200, `status=${health.status}`);
  if (health.status !== 200) {
    console.error(`[2g1-test] Server tidak aktif di ${BASE}.`);
    process.exitCode = 1;
    return;
  }

  // ---- 1-2. Unauthenticated (sebelum fixture) ----
  const anonList = await callApi('/api/surat-masuk/1/disposisi');
  check('1. GET list disposisi tanpa login = 401', anonList.status === 401, `status=${anonList.status}`);
  check('1. pesan 401 aman', anonList.raw.includes(SAFE_401));

  const anonPost = await callApi('/api/surat-masuk/1/disposisi', {
    method: 'POST',
    payload: sampleDisposisi(),
  });
  check('1. POST disposisi tanpa login = 401', anonPost.status === 401, `status=${anonPost.status}`);

  const anonDetail = await callApi('/api/disposisi/1');
  check('2. GET detail disposisi tanpa login = 401', anonDetail.status === 401, `status=${anonDetail.status}`);

  const anonStatus = await callApi('/api/disposisi/1/status', {
    method: 'PUT',
    payload: { status: 'selesai' },
  });
  check('2. PUT status tanpa login = 401', anonStatus.status === 401, `status=${anonStatus.status}`);

  const pool = getPool();
  const cookies = new Map<string, string>();
  const passwords = new Map<string, string>();

  let idA = 0; // surat masuk uji utama
  let idB = 0; // surat masuk uji untuk uji soft-delete
  let row1 = 0; // disposisi oleh admin
  let row2 = 0; // disposisi kedua (dibuat admin — petugas ditolak 403)
  let row3 = 0; // disposisi literal-teks (uji quote)
  let rowB = 0; // disposisi di surat B (ikut tersembunyi setelah surat dihapus)
  // Baseline jumlah SELURUH baris disposisi (data pengguna) — diisi setelah
  // pre-clean. Dipakai pemeriksaan akhir: jumlah akhir WAJIB sama dengan
  // baseline sehingga disposisi milik pengguna tidak pernah ikut terhapus.
  let disposisiAtStart = 0;

  try {
    // ---- Pre-clean (idempoten bila run sebelumnya gagal) ----
    await pool.query(
      'DELETE FROM disposisi WHERE surat_masuk_id IN (SELECT id FROM surat_masuk WHERE nomor_surat LIKE $1)',
      [`${PREFIX}%`],
    );
    await pool.query('DELETE FROM surat_masuk WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
    for (const u of [...FIXTURES, TMP_ADMIN]) {
      await pool.query('DELETE FROM users WHERE username = $1', [u.username]);
    }

    // ---- Baseline disposisi (setelah pre-clean: sisa data test lama sudah
    // dibersihkan, sehingga isi sekarang = data milik pengguna) ----
    const baselineDisp = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM disposisi');
    disposisiAtStart = Number(baselineDisp.rows[0]?.n ?? 0);

    // ---- Fixture users (sementara) ----
    passwords.set(
      FIXTURES[0].username,
      await createFixtureUser(pool, FIXTURES[0].username, FIXTURES[0].role, FIXTURES[0].fullName),
    );
    passwords.set(
      FIXTURES[1].username,
      await createFixtureUser(pool, FIXTURES[1].username, FIXTURES[1].role, FIXTURES[1].fullName),
    );

    const adminPassword = process.env.RBAC_ADMIN_PASSWORD || undefined;
    let adminUsername: string;
    if (adminPassword) {
      adminUsername = 'admin';
    } else {
      adminUsername = TMP_ADMIN.username;
      passwords.set(
        TMP_ADMIN.username,
        await createFixtureUser(pool, TMP_ADMIN.username, 'admin', TMP_ADMIN.fullName),
      );
    }

    // ---- Login ----
    const cAdmin = await login(adminUsername, adminPassword ?? passwords.get(TMP_ADMIN.username) ?? '');
    const cPetugas = await login('disp-tmp-petugas', passwords.get('disp-tmp-petugas') ?? '');
    const cPimpinan = await login('disp-tmp-pimpinan', passwords.get('disp-tmp-pimpinan') ?? '');
    cookies.set('admin', cAdmin);
    cookies.set('petugas', cPetugas);
    cookies.set('pimpinan', cPimpinan);

    const meAdmin = await callApi('/api/auth/me', { cookie: cAdmin });
    const mePetugas = await callApi('/api/auth/me', { cookie: cPetugas });
    const mePimpinan = await callApi('/api/auth/me', { cookie: cPimpinan });
    const adminId = userIdFromMe(meAdmin.body);
    const adminName = userFullNameFromMe(meAdmin.body);
    const petugasId = userIdFromMe(mePetugas.body);
    const petugasName = userFullNameFromMe(mePetugas.body);
    const pimpinanId = userIdFromMe(mePimpinan.body);
    check('login admin & /me = 200 (role admin)', meAdmin.status === 200 && obj(obj(meAdmin.body).user).role === 'admin');
    check('login petugas & /me = 200 (role petugas)', mePetugas.status === 200 && obj(obj(mePetugas.body).user).role === 'petugas');
    check('login pimpinan & /me = 200 (role pimpinan)', mePimpinan.status === 200 && obj(obj(mePimpinan.body).user).role === 'pimpinan');

    // ---- 3. Surat masuk uji + status_disposisi awal ----
    const postSuratA = await callApi('/api/surat-masuk', {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleSurat(`${PREFIX}A001`),
    });
    idA = Number(dataRow(postSuratA.body).id);
    check('3. buat surat masuk uji = 201', postSuratA.status === 201 && idA > 0, `status=${postSuratA.status}, id=${idA}`);
    check(
      '3. status_disposisi awal = Belum Didisposisi',
      dataRow(postSuratA.body).status_disposisi === 'Belum Didisposisi',
      `nilai=${String(dataRow(postSuratA.body).status_disposisi)}`,
    );

    // ---- 4. Kondisi KOSONG: list disposisi surat tanpa baris ----
    const listKosong = await callApi(`/api/surat-masuk/${idA}/disposisi`, { cookie: cAdmin });
    check(
      '4. GET list kosong = 200 + data []',
      listKosong.status === 200 && Array.isArray(dataList(listKosong.body)) && dataList(listKosong.body).length === 0,
      `status=${listKosong.status}, n=${dataList(listKosong.body).length}`,
    );

    // ---- 5. POST admin → 201 (from_user_id dari session; field curian diabaikan) ----
    const post1 = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({
        from_user_id: 999999,
        to_user_id: 999999,
        status: 'selesai',
        created_at: '2000-01-01T00:00:00.000Z',
        id: 999999,
      }),
    });
    const created1 = dataRow(post1.body);
    row1 = Number(created1.id);
    check('5. POST sebagai admin = 201', post1.status === 201 && row1 > 0, `status=${post1.status}, id=${row1}`);
    check(
      '5. dari_user = session admin (bukan body) & nama cocok',
      Number(created1.from_user_id) === adminId && created1.from_full_name === adminName,
      `from=${String(created1.from_user_id)}, nama=${String(created1.from_full_name)}`,
    );
    check(
      '5. tujuan teks bebas tersimpan (kepada_teks), to_user_id NULL',
      created1.kepada_teks === 'Tim Teknis (uji 2G-1)' && created1.to_user_id === null,
      `kepada=${String(created1.kepada_teks)}, to=${String(created1.to_user_id)}`,
    );
    check(
      '5. instruksi/catatan tersimpan; status default menunggu; completed_at NULL',
      created1.instruksi === 'Rekap data kecamatan dan siapkan draft balasan' &&
        created1.catatan === 'Tenggat Jumat' &&
        created1.status === 'menunggu' &&
        created1.completed_at === null,
      `status=${String(created1.status)}`,
    );
    check(
      '5. relasi surat benar & id/status tak-kenal dari body diabaikan',
      Number(created1.surat_masuk_id) === idA && Number(created1.id) !== 999999 && created1.status === 'menunggu',
      `surat=${String(created1.surat_masuk_id)}`,
    );
    check('5. respons tanpa password/session', !post1.raw.includes('password_hash') && !post1.raw.includes('siarsip.sid'));

    // ---- 6. GET list → data cocok ----
    const list1 = await callApi(`/api/surat-masuk/${idA}/disposisi`, { cookie: cAdmin });
    const rows1 = dataList(list1.body);
    check('6. GET list = 200 dengan 1 baris', list1.status === 200 && rows1.length === 1, `n=${rows1.length}`);
    check(
      '6. baris list = baris hasil POST (id sama, kronologis)',
      Number(obj(rows1[0] ?? {}).id) === row1,
      `id=${String(obj(rows1[0] ?? {}).id)}`,
    );

    // ---- 7. Relasi surat: badge status_disposisi berubah ----
    const suratA = await callApi(`/api/surat-masuk/${idA}`, { cookie: cAdmin });
    check(
      "7. status_disposisi surat = 'Diteruskan ke Seksi/Staf'",
      dataRow(suratA.body).status_disposisi === 'Diteruskan ke Seksi/Staf',
      `nilai=${String(dataRow(suratA.body).status_disposisi)}`,
    );
    const listSuratA = await callApi('/api/surat-masuk?limit=100', { cookie: cAdmin });
    const dariList = dataList(listSuratA.body).find(r => Number(obj(r).id) === idA);
    check(
      '7. status_disposisi ikut di respons LIST surat-masuk',
      obj(dariList).status_disposisi === 'Diteruskan ke Seksi/Staf',
      `nilai=${String(obj(dariList).status_disposisi)}`,
    );

    // ---- 8. petugas POST → 403 (2H-6); admin tetap boleh → 201 ----
    const postPetugas = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cPetugas,
      payload: sampleDisposisi({
        kepada: 'Seksi Umum',
        instruksi: 'Teruskan ke seksi terkait',
        catatan: null,
      }),
    });
    check('8. POST sebagai petugas = 403 (2H-6: tulis hanya admin)', postPetugas.status === 403, `status=${postPetugas.status}`);
    check('8. pesan 403 petugas persis & aman', postPetugas.raw.includes(SAFE_403) && !/SELECT|role_id|pg_/i.test(postPetugas.raw));
    const countAfterPetugas = await pool.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM disposisi WHERE surat_masuk_id = $1',
      [idA],
    );
    check('8. penolakan petugas tidak menulis baris', Number(countAfterPetugas.rows[0]?.n) === 1, `rows=${countAfterPetugas.rows[0]?.n}`);

    const post2 = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({
        kepada: 'Seksi Umum',
        instruksi: 'Teruskan ke seksi terkait',
        catatan: null,
      }),
    });
    const created2 = dataRow(post2.body);
    row2 = Number(created2.id);
    check('8. POST sebagai admin = 201', post2.status === 201 && row2 > 0, `status=${post2.status}`);
    check(
      '8. dari_user = admin & catatan null',
      Number(created2.from_user_id) === adminId && created2.from_full_name === adminName && created2.catatan === null,
      `from=${String(created2.from_user_id)}`,
    );

    // ---- 9. pimpinan: boleh baca, tidak boleh tulis ----
    const pList = await callApi(`/api/surat-masuk/${idA}/disposisi`, { cookie: cPimpinan });
    check('9. pimpinan GET list = 200 (dapat memantau)', pList.status === 200 && dataList(pList.body).length === 2, `status=${pList.status}`);
    const pPost = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cPimpinan,
      payload: sampleDisposisi(),
    });
    check('9. pimpinan POST = 403', pPost.status === 403, `status=${pPost.status}`);
    check('9. pesan 403 persis & aman', pPost.raw.includes(SAFE_403) && !/SELECT|role_id|pg_/i.test(pPost.raw));
    check('9. pimpinanId terpakai (session valid)', Number.isSafeInteger(pimpinanId) && pimpinanId > 0, `id=${pimpinanId}`);

    // ---- 10. Validasi 400 ----
    const vKepada = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({ kepada: '   ' }),
    });
    check('10. kepada kosong = 400', vKepada.status === 400 && vKepada.raw.includes('kepada'), `status=${vKepada.status}`);

    const vInstruksi = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({ instruksi: '' }),
    });
    check('10. instruksi kosong = 400', vInstruksi.status === 400 && vInstruksi.raw.includes('instruksi'), `status=${vInstruksi.status}`);

    const vPanjang = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({ instruksi: 'x'.repeat(1001) }),
    });
    check('10. instruksi > 1000 karakter = 400', vPanjang.status === 400, `status=${vPanjang.status}`);

    const vKepadaPanjang = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({ kepada: 'x'.repeat(151) }),
    });
    check('10. kepada > 150 karakter = 400', vKepadaPanjang.status === 400, `status=${vKepadaPanjang.status}`);

    const vCatatan = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({ catatan: 'y'.repeat(501) }),
    });
    check('10. catatan > 500 karakter = 400', vCatatan.status === 400, `status=${vCatatan.status}`);

    const vTipe = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({ kepada: 12345 }),
    });
    check('10. kepada bukan teks = 400', vTipe.status === 400, `status=${vTipe.status}`);

    const vBody = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: [1, 2, 3],
    });
    check('10. body array = 400', vBody.status === 400, `status=${vBody.status}`);
    check('10. pesan 400 aman (tanpa SQL/stack)', !/SELECT|pg_|stack|at \w+\.js/i.test(vKepada.raw));

    // ---- 11. Relasi surat: id tak ada / tak valid ----
    const rTidakAda = await callApi('/api/surat-masuk/999999999/disposisi', {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi(),
    });
    check('11. POST ke surat tidak ada = 404', rTidakAda.status === 404 && rTidakAda.raw.includes(SAFE_404_SURAT), `status=${rTidakAda.status}`);

    const rListTidakAda = await callApi('/api/surat-masuk/999999999/disposisi', { cookie: cAdmin });
    check('11. GET list surat tidak ada = 404', rListTidakAda.status === 404, `status=${rListTidakAda.status}`);

    const rInvalid = await callApi('/api/surat-masuk/abc/disposisi', { cookie: cAdmin });
    check('11. id surat tidak valid = 400', rInvalid.status === 400, `status=${rInvalid.status}`);

    // ---- 12. GET /api/disposisi/:id (detail per baris) ----
    const d1 = await callApi(`/api/disposisi/${row1}`, { cookie: cPimpinan });
    check(
      '12. GET detail = 200 & data cocok',
      d1.status === 200 && Number(dataRow(d1.body).id) === row1 && String(dataRow(d1.body).instruksi).includes('Rekap data kecamatan'),
      `status=${d1.status}`,
    );
    const dTidakAda = await callApi('/api/disposisi/999999999', { cookie: cAdmin });
    check('12. detail tidak ada = 404', dTidakAda.status === 404 && dTidakAda.raw.includes('Disposisi tidak ditemukan.'), `status=${dTidakAda.status}`);
    const dInvalid = await callApi('/api/disposisi/abc', { cookie: cAdmin });
    check('12. detail id tidak valid = 400', dInvalid.status === 400, `status=${dInvalid.status}`);

    // ---- 13. PUT status tindak lanjut ----
    const sPimpinan = await callApi(`/api/disposisi/${row1}/status`, {
      method: 'PUT',
      cookie: cPimpinan,
      payload: { status: 'selesai' },
    });
    check('13. pimpinan PUT status = 403', sPimpinan.status === 403, `status=${sPimpinan.status}`);

    const s1 = await callApi(`/api/disposisi/${row1}/status`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: { status: 'selesai' },
    });
    check(
      "13. admin PUT 'selesai' = 200 + completed_at terisi",
      s1.status === 200 && dataRow(s1.body).status === 'selesai' && dataRow(s1.body).completed_at !== null,
      `status=${s1.status}`,
    );

    // Surat A punya 3 baris (row1 selesai; row2+row3 menunggu) → belum semua selesai.
    const sSuratA1 = await callApi(`/api/surat-masuk/${idA}`, { cookie: cAdmin });
    check(
      '13. badge surat BELUM Selesai bila masih ada baris menunggu',
      dataRow(sSuratA1.body).status_disposisi === 'Diteruskan ke Seksi/Staf',
      `nilai=${String(dataRow(sSuratA1.body).status_disposisi)}`,
    );

    const s2Petugas = await callApi(`/api/disposisi/${row2}/status`, {
      method: 'PUT',
      cookie: cPetugas,
      payload: { status: 'selesai' },
    });
    check("13. petugas PUT 'selesai' = 403 (2H-6: tulis hanya admin)", s2Petugas.status === 403, `status=${s2Petugas.status}`);

    const s2 = await callApi(`/api/disposisi/${row2}/status`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: { status: 'selesai' },
    });
    check("13. admin PUT 'selesai' pada row2 = 200", s2.status === 200 && dataRow(s2.body).status === 'selesai', `status=${s2.status}`);

    // ---- 14. Teks literal (quote/injeksi) tersimpan apa adanya ----
    const injeksi = "Kepala' OR 1=1; DROP TABLE disposisi--";
    const post3 = await callApi(`/api/surat-masuk/${idA}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({ kepada: injeksi, instruksi: 'Instruksi dengan "tanda kutip" & OR 1=1' }),
    });
    row3 = Number(dataRow(post3.body).id);
    check('14. POST teks ber-quote = 201', post3.status === 201 && row3 > 0, `status=${post3.status}`);

    const list3 = await callApi(`/api/surat-masuk/${idA}/disposisi`, { cookie: cAdmin });
    const baris3 = dataList(list3.body).find(r => Number(obj(r).id) === row3);
    check(
      '14. teks injeksi tersimpan literal (bukan dieksekusi)',
      String(obj(baris3).kepada_teks) === injeksi && String(obj(baris3).instruksi).includes('tanda kutip'),
      `kepada=${String(obj(baris3).kepada_teks)}`,
    );
    const tabelUtuh = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM disposisi');
    check('14. tabel disposisi tetap utuh (tanpa DROP)', Number(tabelUtuh.rows[0]?.n) >= 3, `rows=${tabelUtuh.rows[0]?.n}`);

    // Semua 3 baris surat A kini 'selesai'? → baru badge pindah. Selesaikan row3.
    const s3 = await callApi(`/api/disposisi/${row3}/status`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: { status: 'selesai' },
    });
    const sSuratA2 = await callApi(`/api/surat-masuk/${idA}`, { cookie: cAdmin });
    check(
      "13/14. SEMUA baris selesai → badge 'Selesai Ditindaklanjuti'",
      s3.status === 200 && dataRow(sSuratA2.body).status_disposisi === 'Selesai Ditindaklanjuti',
      `put=${s3.status}, badge=${String(dataRow(sSuratA2.body).status_disposisi)}`,
    );

    const sBalik = await callApi(`/api/disposisi/${row1}/status`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: { status: 'menunggu' },
    });
    const sSuratA3 = await callApi(`/api/surat-masuk/${idA}`, { cookie: cAdmin });
    check(
      "13. kembali 'menunggu' → completed_at NULL & badge kembali",
      sBalik.status === 200 && dataRow(sBalik.body).completed_at === null &&
        dataRow(sSuratA3.body).status_disposisi === 'Diteruskan ke Seksi/Staf',
      `badge=${String(dataRow(sSuratA3.body).status_disposisi)}`,
    );

    const sTidakDikenal = await callApi(`/api/disposisi/${row1}/status`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: { status: 'dibatalkan' },
    });
    check('13. status tak dikenal = 400', sTidakDikenal.status === 400 && sTidakDikenal.raw.includes('status'), `status=${sTidakDikenal.status}`);

    const sTanpaField = await callApi(`/api/disposisi/${row1}/status`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: {},
    });
    check('13. body tanpa status = 400', sTanpaField.status === 400, `status=${sTanpaField.status}`);

    const sTidakAda = await callApi('/api/disposisi/999999999/status', {
      method: 'PUT',
      cookie: cAdmin,
      payload: { status: 'selesai' },
    });
    check('13. PUT id tidak ada = 404', sTidakAda.status === 404, `status=${sTidakAda.status}`);

    // ---- 15. Persistensi: verifikasi langsung ke database ----
    const dbRows = await pool.query<{
      id: string;
      surat_masuk_id: string;
      from_user_id: string;
      to_user_id: string | null;
      kepada_teks: string | null;
      status: string;
      completed_at: Date | null;
    }>(
      'SELECT id, surat_masuk_id, from_user_id, to_user_id, kepada_teks, status, completed_at FROM disposisi WHERE surat_masuk_id = $1 ORDER BY id',
      [idA],
    );
    const dbRow1 = dbRows.rows.find(r => Number(r.id) === row1);
    check(
      '15. baris POST tersimpan di database (status menunggu, completed_at NULL)',
      dbRow1 !== undefined &&
        Number(dbRow1.surat_masuk_id) === idA &&
        Number(dbRow1.from_user_id) === adminId &&
        dbRow1.to_user_id === null &&
        dbRow1.status === 'menunggu' &&
        dbRow1.completed_at === null,
      `n=${dbRows.rows.length}`,
    );

    // ---- 16. Surat soft-delete → semua endpoint disposisinya 404 ----
    const postSuratB = await callApi('/api/surat-masuk', {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleSurat(`${PREFIX}B001`),
    });
    idB = Number(dataRow(postSuratB.body).id);
    const postB = await callApi(`/api/surat-masuk/${idB}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi({ kepada: 'Tujuan B', instruksi: 'Instruksi B', catatan: null }),
    });
    rowB = Number(dataRow(postB.body).id);
    check('16. siapkan surat B + disposisi', postSuratB.status === 201 && postB.status === 201, `surat=${idB}, disp=${rowB}`);

    const delB = await callApi(`/api/surat-masuk/${idB}`, { method: 'DELETE', cookie: cAdmin });
    check('16. DELETE surat B (soft) = 200', delB.status === 200, `status=${delB.status}`);

    const bList = await callApi(`/api/surat-masuk/${idB}/disposisi`, { cookie: cAdmin });
    check('16. GET list surat terhapus = 404', bList.status === 404, `status=${bList.status}`);
    const bPost = await callApi(`/api/surat-masuk/${idB}/disposisi`, {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleDisposisi(),
    });
    check('16. POST surat terhapus = 404', bPost.status === 404, `status=${bPost.status}`);
    const bDetail = await callApi(`/api/disposisi/${rowB}`, { cookie: cAdmin });
    check('16. detail disposisi surat terhapus = 404', bDetail.status === 404, `status=${bDetail.status}`);
    const bStatus = await callApi(`/api/disposisi/${rowB}/status`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: { status: 'selesai' },
    });
    check('16. PUT status disposisi surat terhapus = 404', bStatus.status === 404, `status=${bStatus.status}`);

    check(
      '17. pimpinan tidak pernah menerima 401 pada endpoint disposisi',
      pList.status !== 401 && pPost.status !== 401 && sPimpinan.status !== 401,
    );
  } finally {
    // ---- Cleanup WAJIB: disposisi dulu (FK surat RESTRICT), lalu surat, lalu user ----
    let cleanupDispOk = true;
    try {
      await pool.query(
        'DELETE FROM disposisi WHERE surat_masuk_id IN (SELECT id FROM surat_masuk WHERE nomor_surat LIKE $1)',
        [`${PREFIX}%`],
      );
    } catch {
      cleanupDispOk = false;
    }
    check('cleanup: baris disposisi test (prefix TEST-2G1-) dihapus', cleanupDispOk);

    let cleanupSuratOk = true;
    try {
      await pool.query('DELETE FROM surat_masuk WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
    } catch {
      cleanupSuratOk = false;
    }
    check('cleanup: baris surat test (prefix TEST-2G1-) dihapus', cleanupSuratOk);

    for (const [key, cookie] of cookies) {
      try {
        await callApi('/api/auth/logout', { cookie, method: 'POST' });
      } catch {
        console.log(`catatan: logout best-effort "${key}" tidak berhasil`);
      }
    }

    let cleanupUserOk = true;
    try {
      for (const u of [...FIXTURES, TMP_ADMIN]) {
        await pool.query('DELETE FROM users WHERE username = $1', [u.username]);
      }
    } catch {
      cleanupUserOk = false;
    }
    check('cleanup: user fixture dihapus', cleanupUserOk);
    console.log('(cleanup selesai: baris disposisi + baris surat + user fixture + session test)');
  }

  // ---- 17. Kondisi database akhir ----
  const usersN = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM users');
  const rolesN = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM roles');
  const testSurat = await pool.query<{ n: string }>(
    'SELECT count(*)::int AS n FROM surat_masuk WHERE nomor_surat LIKE $1',
    [`${PREFIX}%`],
  );
  const testDisp = await pool.query<{ n: string }>(
    'SELECT count(*)::int AS n FROM disposisi WHERE surat_masuk_id IN (SELECT id FROM surat_masuk WHERE nomor_surat LIKE $1)',
    [`${PREFIX}%`],
  );
  const sisaDisp = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM disposisi');
  const migrations = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM schema_migrations');
  const sessionsN = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM session');
  const suratN = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM surat_masuk');

  // Admin di sini juga fixture sementara (bila RBAC_ADMIN_PASSWORD kosong) dan ikut
  // dihapus pada blok finally, sehingga hasil yang benar adalah 0 user tersisa.
  check('DB akhir: users = 0 (semua user fixture sudah dihapus)', Number(usersN.rows[0]?.n) === 0, `users=${usersN.rows[0]?.n}`);
  check('DB akhir: roles = 3', Number(rolesN.rows[0]?.n) === 3, `roles=${rolesN.rows[0]?.n}`);
  check('DB akhir: tidak ada baris surat test tersisa', Number(testSurat.rows[0]?.n) === 0, `sisa=${testSurat.rows[0]?.n}`);
  check('DB akhir: tidak ada baris disposisi test tersisa', Number(testDisp.rows[0]?.n) === 0, `sisa=${testDisp.rows[0]?.n}`);
  // Data pengguna dicek lewat PERBANDINGAN sebelum vs sesudah (bukan == 0):
  // jumlah akhir harus persis seperti baseline awal — artinya tidak ada baris
  // pengguna yang terhapus/ditambah, dan sisa fixture tercakup juga oleh
  // pemeriksaan prefix TEST-2G1- di atas.
  check(
    'DB akhir: jumlah disposisi = baseline awal (data pengguna utuh, tanpa sisa fixture)',
    Number(sisaDisp.rows[0]?.n) === disposisiAtStart,
    `awal=${disposisiAtStart}, akhir=${sisaDisp.rows[0]?.n}`,
  );
  // Minimal 6 = 001..006 terpasang. Runner migrasi memproses file urut nama
  // dan BERHENTI pada file gagal, sehingga jumlah >= 6 menjamin 006 ikut
  // terpasang. Tidak memakai === N agar tidak pecah lagi tiap migrasi baru.
  check('DB akhir: migration >= 6 (001-006 terpasang)', Number(migrations.rows[0]?.n) >= 6, `migrations=${migrations.rows[0]?.n}`);
  console.log(`(info) total surat_masuk sekarang: ${suratN.rows[0]?.n}, session aktif: ${sessionsN.rows[0]?.n}`);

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
    console.error(
      `[2g1-test] Gagal (kode: ${typeof code === 'string' ? code : 'unknown'}, tipe: ${name}): ${message}`,
    );
    try {
      await closePool();
    } catch {
      // abaikan
    }
    process.exitCode = 1;
  });
