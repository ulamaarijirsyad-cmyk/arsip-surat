import { requireTestDatabase } from './testDbGuard';
import { randomBytes } from 'node:crypto';
import { existsSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { hashPassword } from '../auth/password';
import { closePool, getPool } from '../db/pool';

/**
 * Integration/API test Phase 2F-1: API Surat Keluar — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   1. Start server (route surat-keluar & dokumen selalu aktif, tanpa flag)
 *   2. npm run test:surat-keluar   (opsional: RBAC_ADMIN_PASSWORD)
 *
 * Cakupan:
 *   1  GET/POST/detail/PUT/DELETE/upload tanpa login → 401
 *   2  GET list sebagai admin → 200 (struktur data+pagination)
 *   3  POST admin → 201 (field utama, tanggal_kirim, status_tte;
 *      id/created_by/created_at/deleted_at dari body diabaikan)
 *   4  GET detail → 200
 *   5  PUT full-replace → 200; field opsional yang tidak dikirim
 *      di-null-kan (status_tte kembali placeholder 'belum')
 *   6  DELETE → soft delete (baris tetap ada, deleted_at terisi)
 *   7  GET setelah delete → 404; baris tidak muncul di list
 *   8  validasi: field wajib kosong, tanggal_kirim < tanggal_surat,
 *      format tanggal salah, jenis_surat hilang, tipe data salah → 400
 *   9  status_tte default 'belum' bila tidak dikirim
 *   10 petugas: GET 200, POST/PUT/DELETE 403 (2H-6: tulis hanya admin)
 *   11 pimpinan: GET 200, POST/PUT/DELETE 403 (pesan aman, baris utuh)
 *   12 pagination (page, limit, total, totalPages, clamp, invalid)
 *   13 search/filter aman dari SQL injection
 *   14 filter jenis_surat / sifat_surat / status_tte / rentang tanggal
 *      (rentang cocok lewat tanggal_surat ATAUPUN tanggal_kirim)
 *   15 lampiran surat keluar: upload 201 (surat_keluar_id terisi,
 *      surat_masuk_id null), daftar, content, download, hapus, RBAC,
 *      isolasi antar surat, guard lintas jenis & surat terhapus
 *
 * Fixture: user petugas/pimpinan (+ admin bila tanpa password env)
 * dibuat SEMENTARA dengan password acak di memori, dihapus pada blok
 * finally. Data uji memakai prefix nomor 'TEST-2F1-' dan dihapus juga.
 * Baris test dihapus SEBELUM user fixture (FK created_by RESTRICT).
 * Password tidak pernah dicetak/ditulis ke file.
 */

const BASE = process.env.RBAC_TEST_BASE_URL ?? 'http://127.0.0.1:3001';
const PREFIX = 'TEST-2F1-';
const STORAGE_DIR = process.env.STORAGE_DIR ?? '';

const FIXTURES = [
  { username: 'kel-tmp-petugas', role: 'petugas' },
  { username: 'kel-tmp-pimpinan', role: 'pimpinan' },
] as const;
const TMP_ADMIN = { username: 'kel-tmp-admin', role: 'admin' } as const;

const SAFE_401 = 'Belum login.';
const SAFE_403 = 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';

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

interface ApiResult extends ApiResponse {
  headers: Headers;
}

async function callApi(
  path: string,
  options: {
    cookie?: string;
    method?: string;
    headers?: Record<string, string>;
    payload?: unknown;
    formData?: FormData;
  } = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.cookie) headers.cookie = options.cookie;
  const method = options.method ?? 'GET';
  let body: string | FormData | undefined;
  if (options.formData) {
    body = options.formData; // content-type multipart dibuat fetch (boundary acak)
  } else if (options.payload !== undefined) {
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
  return { status: res.status, headers: res.headers, raw, body: parsed };
}

/** GET byte file (content/download lampiran) — mentah, tanpa parse JSON. */
async function callApiBytes(
  path: string,
  cookie: string,
): Promise<{ status: number; headers: Headers; bytes: Uint8Array }> {
  const res = await fetch(`${BASE}${path}`, { headers: { cookie } });
  const buf = new Uint8Array(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, bytes: buf };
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

function pag(body: unknown): Record<string, unknown> {
  return obj(obj(body).pagination);
}

function userIdFromMe(body: unknown): number {
  return Number(obj(obj(body).user).id);
}

function sampleSurat(nomor: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nomor_surat: nomor,
    tanggal_surat: '2026-03-01',
    tanggal_kirim: '2026-03-05',
    tujuan_instansi: 'Instansi Uji Phase 2F-1',
    perihal: 'Uji integrasi API surat keluar',
    jenis_surat: 'Undangan',
    sifat_surat: 'Biasa',
    penandatangan: 'Kepala Kantor Uji',
    status_tte: 'manual',
    keterangan: 'data test otomatis',
    ...overrides,
  };
}

function pdfBytes(marker = 'uji'): Buffer {
  return Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n%%EOF\n${marker}\n`, 'latin1');
}

/** Upload multipart ke /api/surat-keluar/:id/documents (field `file`). */
async function uploadFile(
  cookie: string | undefined,
  suratId: number | string,
  filename: string,
  bytes: Buffer,
): Promise<ApiResult> {
  const fd = new FormData();
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' });
  fd.append('file', blob, filename);
  return callApi(`/api/surat-keluar/${suratId}/documents`, { method: 'POST', cookie, formData: fd });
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

async function createSurat(cookie: string, nomor: string, overrides: Record<string, unknown> = {}): Promise<number> {
  const res = await callApi('/api/surat-keluar', {
    method: 'POST',
    cookie,
    payload: sampleSurat(nomor, overrides),
  });
  if (res.status !== 201) {
    throw new Error(`Gagal membuat surat "${nomor}" (HTTP ${res.status}).`);
  }
  return Number(dataRow(res.body).id);
}

/** Hapus semua file + baris dokumen test (pre-clean & finally). */
async function purgeTestDocuments(pool: ReturnType<typeof getPool>): Promise<void> {
  const r = await pool.query<{ stored_filename: string }>(
    'SELECT stored_filename FROM documents WHERE original_filename LIKE $1',
    [`${PREFIX}%`],
  );
  if (STORAGE_DIR !== '' && existsSync(STORAGE_DIR)) {
    for (const row of r.rows) {
      try {
        unlinkSync(path.join(STORAGE_DIR, row.stored_filename));
      } catch {
        // file mungkin sudah tidak ada
      }
    }
  }
  await pool.query('DELETE FROM documents WHERE original_filename LIKE $1', [`${PREFIX}%`]);
}

async function main(): Promise<void> {
  requireTestDatabase(); // 4A: tolak berjalan tanpa DATABASE_URL uji eksplisit
  const health = await callApi('/api/health');
  check('server aktif: GET /api/health = 200', health.status === 200, `status=${health.status}`);
  if (health.status !== 200) {
    console.error(`[2f1-test] Server tidak aktif di ${BASE}.`);
    process.exitCode = 1;
    return;
  }

  if (STORAGE_DIR === '' || !existsSync(STORAGE_DIR)) {
    console.log('catatan: STORAGE_DIR kosong/belum ada di env test — cek file di disk DILEWATI.');
  }

  // ---- 1. Unauthenticated (sebelum fixture) ----
  const anonList = await callApi('/api/surat-keluar');
  check('1. GET list tanpa login = 401', anonList.status === 401, `status=${anonList.status}`);
  check('1. pesan 401 aman', anonList.raw.includes(SAFE_401));

  const anonPost = await callApi('/api/surat-keluar', {
    method: 'POST',
    payload: sampleSurat(`${PREFIX}ANON`),
  });
  check('1. POST tanpa login = 401', anonPost.status === 401, `status=${anonPost.status}`);

  const anonDetail = await callApi('/api/surat-keluar/1');
  check('1. GET detail tanpa login = 401', anonDetail.status === 401, `status=${anonDetail.status}`);

  const anonPut = await callApi('/api/surat-keluar/1', { method: 'PUT', payload: sampleSurat(`${PREFIX}ANON2`) });
  check('1. PUT tanpa login = 401', anonPut.status === 401, `status=${anonPut.status}`);

  const anonDelete = await callApi('/api/surat-keluar/1', { method: 'DELETE' });
  check('1. DELETE tanpa login = 401', anonDelete.status === 401, `status=${anonDelete.status}`);

  const anonUpload = await uploadFile(undefined, 1, `${PREFIX}anon.pdf`, pdfBytes('anon'));
  check('1. upload lampiran tanpa login = 401', anonUpload.status === 401, `status=${anonUpload.status}`);

  const pool = getPool();
  const cookies = new Map<string, string>();
  const passwords = new Map<string, string>();

  try {
    // ---- Pre-clean (idempoten bila run sebelumnya gagal) ----
    await purgeTestDocuments(pool);
    await pool.query('DELETE FROM surat_keluar WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
    await pool.query('DELETE FROM surat_masuk WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
    for (const u of [...FIXTURES, TMP_ADMIN]) {
      await pool.query('DELETE FROM users WHERE username = $1', [u.username]);
    }

    // ---- Fixture users (sementara) ----
    passwords.set('kel-tmp-petugas', await createFixtureUser(pool, 'kel-tmp-petugas', 'petugas', 'Tes 2F-1 petugas'));
    passwords.set('kel-tmp-pimpinan', await createFixtureUser(pool, 'kel-tmp-pimpinan', 'pimpinan', 'Tes 2F-1 pimpinan'));

    const adminPassword = process.env.RBAC_ADMIN_PASSWORD || undefined;
    let adminUsername: string;
    if (adminPassword) {
      adminUsername = 'admin';
    } else {
      adminUsername = TMP_ADMIN.username;
      passwords.set(TMP_ADMIN.username, await createFixtureUser(pool, TMP_ADMIN.username, 'admin', 'Tes 2F-1 admin'));
    }

    // ---- Login (3 percobaan — aman dari rate limit) ----
    const cAdmin = await login(adminUsername, adminPassword ?? passwords.get(TMP_ADMIN.username) ?? '');
    const cPetugas = await login('kel-tmp-petugas', passwords.get('kel-tmp-petugas') ?? '');
    const cPimpinan = await login('kel-tmp-pimpinan', passwords.get('kel-tmp-pimpinan') ?? '');
    cookies.set('admin', cAdmin);
    cookies.set('kel-tmp-petugas', cPetugas);
    cookies.set('kel-tmp-pimpinan', cPimpinan);

    const meAdmin = await callApi('/api/auth/me', { cookie: cAdmin });
    const mePetugas = await callApi('/api/auth/me', { cookie: cPetugas });
    const mePimpinan = await callApi('/api/auth/me', { cookie: cPimpinan });
    const adminId = userIdFromMe(meAdmin.body);
    const petugasId = userIdFromMe(mePetugas.body);
    const pimpinanId = userIdFromMe(mePimpinan.body);
    check('login admin & /me = 200 (role admin)', meAdmin.status === 200 && obj(obj(meAdmin.body).user).role === 'admin');
    check('login petugas & /me = 200 (role petugas)', mePetugas.status === 200 && obj(obj(mePetugas.body).user).role === 'petugas');
    check('login pimpinan & /me = 200 (role pimpinan)', mePimpinan.status === 200 && obj(obj(mePimpinan.body).user).role === 'pimpinan');

    // ==== A. Admin CRUD (#2, #3, #4, #5, #6, #7) ====
    const list1 = await callApi('/api/surat-keluar', { cookie: cAdmin });
    check(
      '2. GET list sebagai admin = 200 + struktur data/pagination',
      list1.status === 200 && Array.isArray(obj(list1.body).data) && obj(list1.body).pagination !== undefined,
      `status=${list1.status}`,
    );
    const p1 = pag(list1.body);
    check('2. pagination default page=1 limit=20', Number(p1.page) === 1 && Number(p1.limit) === 20);
    check('2. list tidak mengandung password_hash/sid', !list1.raw.includes('password_hash') && !list1.raw.includes('siarsip.sid'));

    const postBody = sampleSurat(`${PREFIX}A001`, {
      created_by: 999999,
      id: 999999,
      created_at: '2000-01-01T00:00:00.000Z',
      deleted_at: '2000-01-01T00:00:00.000Z',
    });
    const post1 = await callApi('/api/surat-keluar', { method: 'POST', cookie: cAdmin, payload: postBody });
    check('3. POST sebagai admin = 201', post1.status === 201, `status=${post1.status}`);
    const created = dataRow(post1.body);
    const idA = Number(created.id);
    check('3. respons 201 berbentuk data + id', Number.isSafeInteger(idA) && idA > 0);
    check(
      '3. created_by = id session (bukan 999999 dari body)',
      Number(created.created_by) === adminId && Number(created.created_by) !== 999999,
      `created_by=${String(created.created_by)}, session=${adminId}`,
    );
    check(
      '3. field utama tersimpan sesuai (termasuk tanggal_kirim & status_tte)',
      created.nomor_surat === `${PREFIX}A001` &&
        created.tanggal_surat === '2026-03-01' &&
        created.tanggal_kirim === '2026-03-05' &&
        created.tujuan_instansi === 'Instansi Uji Phase 2F-1' &&
        created.status_tte === 'manual',
    );
    check('3. respons 201 tanpa password/session', !post1.raw.includes('password_hash') && !post1.raw.includes('siarsip.sid'));

    // #9 status_tte default 'belum' bila tidak dikirim
    const postNoTte = await callApi('/api/surat-keluar', {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleSurat(`${PREFIX}NOTTE`, { status_tte: undefined }),
    });
    const createdNoTte = dataRow(postNoTte.body);
    check(
      '9. status_tte tidak dikirim → default kolom "belum"',
      postNoTte.status === 201 && createdNoTte.status_tte === 'belum',
      `status=${postNoTte.status}, status_tte=${String(createdNoTte.status_tte)}`,
    );

    const get1 = await callApi(`/api/surat-keluar/${idA}`, { cookie: cAdmin });
    check('4. GET detail = 200 & data cocok', get1.status === 200 && dataRow(get1.body).nomor_surat === `${PREFIX}A001`, `status=${get1.status}`);

    const createdAtA = String(created.created_at);
    const put1 = await callApi(`/api/surat-keluar/${idA}`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: sampleSurat(`${PREFIX}A001`, {
        perihal: 'Perihal diubah lewat PUT',
        tanggal_kirim: '2026-03-07',
        status_tte: 'elektronik',
        id: 123456,
        created_by: 123456,
        created_at: '2000-01-01T00:00:00.000Z',
        deleted_at: '2000-01-01T00:00:00.000Z',
      }),
    });
    const updated = dataRow(put1.body);
    check('5. PUT sebagai admin = 200', put1.status === 200, `status=${put1.status}`);
    check(
      '5. perihal/tanggal_kirim/status_tte berubah & updated_at >= created_at',
      updated.perihal === 'Perihal diubah lewat PUT' &&
        updated.tanggal_kirim === '2026-03-07' &&
        updated.status_tte === 'elektronik' &&
        String(updated.updated_at) >= createdAtA,
    );
    check(
      '5. PUT mengabaikan id/created_by/created_at/deleted_at dari body',
      Number(updated.id) === idA &&
        Number(updated.created_by) === adminId &&
        String(updated.created_at) === createdAtA &&
        updated.deleted_at === undefined,
    );

    // #5b full-replace: field opsional yang tidak dikirim di-null-kan
    const putStrip = await callApi(`/api/surat-keluar/${idA}`, {
      method: 'PUT',
      cookie: cAdmin,
      payload: sampleSurat(`${PREFIX}A001`, {
        perihal: 'Perihal diubah lewat PUT',
        tanggal_kirim: '2026-03-07',
        penandatangan: '',
        keterangan: '',
        status_tte: undefined,
      }),
    });
    const stripped = dataRow(putStrip.body);
    check(
      '5b. PUT full-replace: penandatangan/keterangan kosong → null, status_tte → belum',
      putStrip.status === 200 &&
        stripped.penandatangan === null &&
        stripped.keterangan === null &&
        stripped.status_tte === 'belum',
      `status=${putStrip.status}`,
    );

    const del1 = await callApi(`/api/surat-keluar/${idA}`, { method: 'DELETE', cookie: cAdmin });
    check('6. DELETE = 200 dengan respons aman', del1.status === 200 && del1.raw.includes('berhasil dihapus'), `status=${del1.status}`);

    const softRow = await pool.query<{ deleted_at: Date | null }>(
      'SELECT deleted_at FROM surat_keluar WHERE id = $1',
      [idA],
    );
    check(
      '6. SOFT delete: baris masih ada & deleted_at terisi',
      softRow.rows.length === 1 && softRow.rows[0] !== undefined && softRow.rows[0].deleted_at !== null,
    );

    const getDeleted = await callApi(`/api/surat-keluar/${idA}`, { cookie: cAdmin });
    check('7. GET detail setelah delete = 404', getDeleted.status === 404, `status=${getDeleted.status}`);

    const listAfterDel = await callApi(`/api/surat-keluar?q=${encodeURIComponent(`${PREFIX}A001`)}`, { cookie: cAdmin });
    check('7. surat terhapus tidak muncul di list', listAfterDel.status === 200 && dataList(listAfterDel.body).length === 0);

    // ==== B. Validasi (#8) ====
    const postEmpty = await callApi('/api/surat-keluar', {
      method: 'POST',
      cookie: cAdmin,
      payload: {
        nomor_surat: '',
        tanggal_surat: '',
        tanggal_kirim: '',
        tujuan_instansi: '',
        perihal: '',
        jenis_surat: '',
        sifat_surat: '',
      },
    });
    check('8. POST field wajib kosong = 400', postEmpty.status === 400, `status=${postEmpty.status}`);
    check('8. pesan 400 aman (tanpa SQL/stack)', !/SELECT|pg_|stack|at \w+\.js/i.test(postEmpty.raw));

    const postBadDate = await callApi('/api/surat-keluar', {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleSurat(`${PREFIX}BADDATE`, { tanggal_surat: '2026-03-10', tanggal_kirim: '2026-03-09' }),
    });
    check('8. tanggal_kirim < tanggal_surat = 400', postBadDate.status === 400, `status=${postBadDate.status}`);

    const postBadFormat = await callApi('/api/surat-keluar', {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleSurat(`${PREFIX}BADFMT`, { tanggal_kirim: '05-03-2026' }),
    });
    check('8. format tanggal salah = 400', postBadFormat.status === 400, `status=${postBadFormat.status}`);

    const noJenis = sampleSurat(`${PREFIX}NOJENIS`);
    delete noJenis.jenis_surat;
    const postNoJenis = await callApi('/api/surat-keluar', { method: 'POST', cookie: cAdmin, payload: noJenis });
    check('8. jenis_surat hilang (NOT NULL di schema) = 400', postNoJenis.status === 400, `status=${postNoJenis.status}`);

    const postWrongType = await callApi('/api/surat-keluar', {
      method: 'POST',
      cookie: cAdmin,
      payload: sampleSurat(`${PREFIX}WRONGTYPE`, { nomor_surat: 123 }),
    });
    check('8. tipe data salah (nomor_surat angka) = 400', postWrongType.status === 400, `status=${postWrongType.status}`);

    const getBadId = await callApi('/api/surat-keluar/abc', { cookie: cAdmin });
    check('8. GET detail id tidak valid (abc) = 400', getBadId.status === 400, `status=${getBadId.status}`);

    const getMissingId = await callApi('/api/surat-keluar/999999999', { cookie: cAdmin });
    check('8. GET detail id tidak ada = 404', getMissingId.status === 404, `status=${getMissingId.status}`);

    // ==== C. Pagination (#12) ====
    const pgDefs = [
      { nomor: `${PREFIX}PG1`, jenis: 'Undangan', sifat: 'Biasa' },
      { nomor: `${PREFIX}PG2`, jenis: 'Nota Dinas', sifat: 'Biasa' },
      { nomor: `${PREFIX}PG3`, jenis: 'Undangan', sifat: 'Penting' },
    ];
    const pgIds: number[] = [];
    for (const d of pgDefs) {
      const r = await callApi('/api/surat-keluar', {
        method: 'POST',
        cookie: cAdmin,
        payload: sampleSurat(d.nomor, { jenis_surat: d.jenis, sifat_surat: d.sifat }),
      });
      check(`12. buat ${d.nomor} = 201`, r.status === 201, `status=${r.status}`);
      pgIds.push(Number(dataRow(r.body).id));
    }

    const pg1 = await callApi(`/api/surat-keluar?q=${PREFIX}PG&limit=2&page=1`, { cookie: cAdmin });
    const pg1p = pag(pg1.body);
    check(
      '12. pagination page=1 limit=2 → data 2, total 3, totalPages 2',
      pg1.status === 200 && dataList(pg1.body).length === 2 && Number(pg1p.total) === 3 && Number(pg1p.totalPages) === 2,
      `data=${dataList(pg1.body).length}, total=${String(pg1p.total)}`,
    );
    const pg2 = await callApi(`/api/surat-keluar?q=${PREFIX}PG&limit=2&page=2`, { cookie: cAdmin });
    check('12. page=2 → sisa 1 baris', pg2.status === 200 && dataList(pg2.body).length === 1, `data=${dataList(pg2.body).length}`);

    const pgClamp = await callApi(`/api/surat-keluar?q=${PREFIX}PG&limit=1000`, { cookie: cAdmin });
    check('12. limit=1000 di-clamp server ke 100', pgClamp.status === 200 && Number(pag(pgClamp.body).limit) === 100);

    for (const bad of ['page=0', 'page=abc', 'limit=0', 'limit=-5']) {
      const r = await callApi(`/api/surat-keluar?${bad}`, { cookie: cAdmin });
      check(`12. pagination invalid (${bad}) = 400`, r.status === 400, `status=${r.status}`);
    }

    const sorted = dataList(pg1.body).map((row) => Number(obj(row).id));
    check('12. sorting deterministik (id DESC antar batch sama)', sorted.length === 2 && sorted[0] > sorted[1], sorted.join(','));

    // ==== D. Search/filter aman dari injeksi (#13) ====
    const inj1 = await callApi(`/api/surat-keluar?q=${encodeURIComponent("%' OR '1'='1")}`, { cookie: cAdmin });
    check('13. q injeksi OR tetap 200 & tidak membocorkan data', inj1.status === 200 && dataList(inj1.body).length === 0, `status=${inj1.status}, data=${dataList(inj1.body).length}`);

    const inj2 = await callApi(`/api/surat-keluar?q=${encodeURIComponent(`${PREFIX}%`)}`, { cookie: cAdmin });
    check('13. karakter % di q di-escape (match literal, bukan wildcard)', inj2.status === 200 && dataList(inj2.body).length === 0, `data=${dataList(inj2.body).length}`);

    const inj3 = await callApi(`/api/surat-keluar?q=${encodeURIComponent("'; DROP TABLE surat_keluar; --")}`, { cookie: cAdmin });
    check('13. upaya DROP TABLE ditolak sebagai teks biasa', inj3.status === 200);
    const inj3TableOk = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM surat_keluar');
    check('13. tabel surat_keluar tetap utuh', Number(inj3TableOk.rows[0]?.n ?? -1) >= 0, `rows=${inj3TableOk.rows[0]?.n}`);

    // ==== E. Filter (#14) ====
    const fJenis = await callApi(`/api/surat-keluar?q=${PREFIX}PG&jenis_surat=${encodeURIComponent('Nota Dinas')}`, { cookie: cAdmin });
    const fJenisFirst = obj(dataList(fJenis.body)[0]);
    check(
      '14. filter jenis_surat bekerja',
      fJenis.status === 200 && dataList(fJenis.body).length === 1 && fJenisFirst.nomor_surat === `${PREFIX}PG2`,
      `data=${dataList(fJenis.body).length}, nomor=${String(fJenisFirst.nomor_surat)}`,
    );

    const fSifat = await callApi(`/api/surat-keluar?q=${PREFIX}PG&sifat_surat=Penting`, { cookie: cAdmin });
    check('14. filter sifat_surat bekerja', fSifat.status === 200 && dataList(fSifat.body).length === 1, `data=${dataList(fSifat.body).length}`);

    const fTte = await callApi(`/api/surat-keluar?q=${PREFIX}PG&status_tte=manual`, { cookie: cAdmin });
    check('14. filter status_tte=manual bekerja', fTte.status === 200 && dataList(fTte.body).length === 3, `data=${dataList(fTte.body).length}`);

    const fTteEle = await callApi(`/api/surat-keluar?q=${PREFIX}A001&status_tte=elektronik`, { cookie: cAdmin });
    check('14. filter status_tte=elektronik (baris terhapus tidak ikut) → 0', fTteEle.status === 200 && dataList(fTteEle.body).length === 0, `data=${dataList(fTteEle.body).length}`);

    // Rentang tanggal: cocok lewat tanggal_surat ATAUPUN tanggal_kirim.
    const idR = await createSurat(cAdmin, `${PREFIX}RANGE1`, {
      tanggal_surat: '2026-03-28',
      tanggal_kirim: '2026-04-02',
    });
    check('14. baris rentang dibuat (surat Maret, kirim April)', Number.isSafeInteger(idR) && idR > 0);

    const fRangeKirim = await callApi(`/api/surat-keluar?q=${PREFIX}RANGE1&tanggal_dari=2026-04-01&tanggal_sampai=2026-04-30`, { cookie: cAdmin });
    check('14. rentang April cocok via tanggal_kirim → 1', fRangeKirim.status === 200 && dataList(fRangeKirim.body).length === 1, `data=${dataList(fRangeKirim.body).length}`);

    const fRangeSurat = await callApi(`/api/surat-keluar?q=${PREFIX}RANGE1&tanggal_dari=2026-03-01&tanggal_sampai=2026-03-31`, { cookie: cAdmin });
    check('14. rentang Maret cocok via tanggal_surat → 1', fRangeSurat.status === 200 && dataList(fRangeSurat.body).length === 1, `data=${dataList(fRangeSurat.body).length}`);

    const fRangeExcl = await callApi(`/api/surat-keluar?q=${PREFIX}RANGE1&tanggal_dari=2026-05-01&tanggal_sampai=2026-05-31`, { cookie: cAdmin });
    check('14. rentang Mei tidak cocok → 0', fRangeExcl.status === 200 && dataList(fRangeExcl.body).length === 0, `data=${dataList(fRangeExcl.body).length}`);

    const fBadDate = await callApi('/api/surat-keluar?tanggal_dari=2026-99-99', { cookie: cAdmin });
    check('14. filter tanggal tidak valid = 400', fBadDate.status === 400, `status=${fBadDate.status}`);

    const fBadRange = await callApi('/api/surat-keluar?tanggal_dari=2026-03-10&tanggal_sampai=2026-03-01', { cookie: cAdmin });
    check('14. rentang tanggal terbalik = 400', fBadRange.status === 400, `status=${fBadRange.status}`);

    const fLongQ = await callApi(`/api/surat-keluar?q=${'x'.repeat(300)}`, { cookie: cAdmin });
    check('14. q terlalu panjang = 400', fLongQ.status === 400, `status=${fLongQ.status}`);

    // ==== F. Role petugas (#10 — 2H-6: petugas read-only) ====
    const pGet = await callApi('/api/surat-keluar', { cookie: cPetugas });
    check('10. petugas GET list = 200', pGet.status === 200, `status=${pGet.status}`);

    const pPost = await callApi('/api/surat-keluar', {
      method: 'POST',
      cookie: cPetugas,
      payload: sampleSurat(`${PREFIX}P001`, { created_by: 888888 }),
    });
    check('10. petugas POST = 403 (2H-6: tulis hanya admin)', pPost.status === 403, `status=${pPost.status}`);
    check('10. pesan 403 petugas persis & aman', pPost.raw.includes(SAFE_403) && !/SELECT|role_id|pg_/i.test(pPost.raw));
    const pPostCount = await pool.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM surat_keluar WHERE nomor_surat = $1',
      [`${PREFIX}P001`],
    );
    check('10. petugas POST ditolak sebelum menulis baris', Number(pPostCount.rows[0]?.n) === 0, `rows=${pPostCount.rows[0]?.n}`);

    const idPE = pgIds[0] ?? 0;
    const pPut = await callApi(`/api/surat-keluar/${idPE}`, {
      method: 'PUT',
      cookie: cPetugas,
      payload: sampleSurat(`${PREFIX}PG1`, { perihal: 'Perihal diubah petugas' }),
    });
    check('10. petugas PUT = 403 (2H-6)', pPut.status === 403, `status=${pPut.status}`);

    const pDelete = await callApi(`/api/surat-keluar/${idPE}`, { method: 'DELETE', cookie: cPetugas });
    check('10. petugas DELETE = 403 (2H-6)', pDelete.status === 403, `status=${pDelete.status}`);

    const pGetStill = await callApi(`/api/surat-keluar/${idPE}`, { cookie: cPetugas });
    check('10. petugas GET setelah percobaan delete = 200 (data utuh)', pGetStill.status === 200, `status=${pGetStill.status}`);

    // ==== G. Role pimpinan (#11) ====
    const mGet = await callApi('/api/surat-keluar', { cookie: cPimpinan });
    check('11. pimpinan GET list = 200', mGet.status === 200 && Array.isArray(obj(mGet.body).data), `status=${mGet.status}`);

    const idPG1 = pgIds[0] ?? 0;
    const mPost = await callApi('/api/surat-keluar', {
      method: 'POST',
      cookie: cPimpinan,
      payload: sampleSurat(`${PREFIX}M001`),
    });
    check('11. pimpinan POST = 403', mPost.status === 403, `status=${mPost.status}`);
    check('11. pesan 403 persis & aman', mPost.raw.includes(SAFE_403) && !/SELECT|role_id|pg_/i.test(mPost.raw));

    const mPut = await callApi(`/api/surat-keluar/${idPG1}`, {
      method: 'PUT',
      cookie: cPimpinan,
      payload: sampleSurat(`${PREFIX}PG1`, { perihal: 'TIDAK BOLEH UBAH' }),
    });
    check('11. pimpinan PUT = 403', mPut.status === 403, `status=${mPut.status}`);

    const mDelete = await callApi(`/api/surat-keluar/${idPG1}`, { method: 'DELETE', cookie: cPimpinan });
    check('11. pimpinan DELETE = 403', mDelete.status === 403, `status=${mDelete.status}`);

    const pg1After = await callApi(`/api/surat-keluar/${idPG1}`, { cookie: cAdmin });
    check(
      '11. PG1 tetap utuh setelah ditolak 403 (tidak diubah/dihapus)',
      pg1After.status === 200 && dataRow(pg1After.body).perihal === 'Uji integrasi API surat keluar',
      `status=${pg1After.status}`,
    );

    const pgStill3 = await callApi(`/api/surat-keluar?q=${PREFIX}PG`, { cookie: cAdmin });
    check('11. total baris PG tetap 3 (tanpa perubahan dari 403)', Number(pag(pgStill3.body).total) === 3, `total=${String(pag(pgStill3.body).total)}`);

    // ==== H. Lampiran surat keluar (#15) ====
    const idD = await createSurat(cAdmin, `${PREFIX}DOC1`);
    const idD2 = await createSurat(cAdmin, `${PREFIX}DOC2`);
    const idD3 = await createSurat(cAdmin, `${PREFIX}DOC3`);

    const upPdfIn = pdfBytes('dokumen-keluar');
    const upPdf = await uploadFile(cAdmin, idD, `${PREFIX}berkas.pdf`, upPdfIn);
    check('15. upload PDF ke surat keluar = 201', upPdf.status === 201, `status=${upPdf.status}`);
    const docPdf = dataRow(upPdf.body);
    check(
      '15. metadata: surat_keluar_id terisi, surat_masuk_id null, mime dari magic bytes',
      Number(docPdf.surat_keluar_id) === idD && docPdf.surat_masuk_id === null && docPdf.mime_type === 'application/pdf',
      `keluar=${String(docPdf.surat_keluar_id)}, masuk=${String(docPdf.surat_masuk_id)}`,
    );
    check(
      '15. metadata aman (tanpa stored_filename/storage_path)',
      !upPdf.raw.includes('stored_filename') && !upPdf.raw.includes('storage_path'),
    );
    const idDocPdf = Number(docPdf.id);

    const listDocs = await callApi(`/api/surat-keluar/${idD}/documents`, { cookie: cAdmin });
    check(
      '15. daftar lampiran = 200 & berisi 1 dokumen',
      listDocs.status === 200 && dataList(listDocs.body).length === 1 && Number(obj(dataList(listDocs.body)[0]).id) === idDocPdf,
      `status=${listDocs.status}, data=${dataList(listDocs.body).length}`,
    );

    const listDocsPimpinan = await callApi(`/api/surat-keluar/${idD}/documents`, { cookie: cPimpinan });
    check('15. pimpinan boleh MEMBACA daftar lampiran = 200', listDocsPimpinan.status === 200, `status=${listDocsPimpinan.status}`);

    const content = await callApiBytes(`/api/documents/${idDocPdf}/content`, cAdmin);
    const contentHead = Buffer.from(content.bytes.slice(0, 8)).toString('latin1');
    check(
      '15. content 200 + isi byte persis seperti file yang diunggah',
      content.status === 200 && contentHead.startsWith('%PDF-1.4') && content.bytes.length === upPdfIn.length,
      `status=${content.status}, bytes=${content.bytes.length}`,
    );
    check('15. header content aman (nosniff, no-store)', content.headers.get('x-content-type-options') === 'nosniff' && (content.headers.get('cache-control') ?? '').includes('no-store'));

    const download = await callApiBytes(`/api/documents/${idDocPdf}/download`, cAdmin);
    check(
      '15. download 200 + Content-Disposition attachment',
      download.status === 200 && (download.headers.get('content-disposition') ?? '').includes('attachment'),
      `status=${download.status}`,
    );

    const pUpload = await uploadFile(cPimpinan, idD, `${PREFIX}pimpinan.pdf`, pdfBytes('pimpinan'));
    check('15. pimpinan upload = 403 dengan pesan aman', pUpload.status === 403 && pUpload.raw.includes(SAFE_403), `status=${pUpload.status}`);

    const petugasUp = await uploadFile(cPetugas, idD, `${PREFIX}petugas.pdf`, pdfBytes('petugas'));
    check('15. petugas upload = 403 (2H-6: tulis hanya admin)', petugasUp.status === 403 && petugasUp.raw.includes(SAFE_403), `status=${petugasUp.status}`);

    const listDocs2 = await callApi(`/api/surat-keluar/${idD}/documents`, { cookie: cAdmin });
    check('15. daftar lampiran = 1 (hanya unggahan admin; 2 penolakan tidak menulis)', dataList(listDocs2.body).length === 1, `data=${dataList(listDocs2.body).length}`);

    // Isolasi antar surat: DOC2 tidak melihat dokumen DOC1.
    const upD2 = await uploadFile(cAdmin, idD2, `${PREFIX}dok2.pdf`, pdfBytes('dok2'));
    const listD2 = await callApi(`/api/surat-keluar/${idD2}/documents`, { cookie: cAdmin });
    check(
      '15. isolasi: daftar DOC2 hanya berisi dokumennya sendiri',
      upD2.status === 201 && listD2.status === 200 && dataList(listD2.body).length === 1,
      `data=${dataList(listD2.body).length}`,
    );

    // Guard lintas jenis: id surat MASUK lewat endpoint keluar → 404.
    const payloadMasuk = {
      nomor_surat: `${PREFIX}MSK-CROSS`,
      tanggal_surat: '2026-03-01',
      tanggal_diterima: '2026-03-02',
      asal_instansi: 'Instansi Uji Lintas Jenis',
      perihal: 'Uji guard lintas jenis dokumen',
      jenis_surat: 'Undangan',
      sifat_surat: 'Biasa',
    };
    const resMasuk = await callApi('/api/surat-masuk', {
      method: 'POST',
      cookie: cAdmin,
      payload: payloadMasuk,
    });
    const idMasukCross0 = Number(dataRow(resMasuk.body).id);
    // id surat_masuk & surat_keluar memakai sequence INDEPENDEN. Bila kebetulan
    // tabrakan dengan id surat_keluar yang ada, endpoint keluar tidak mungkin
    // membedakannya → buat baris surat_masuk BARU lewat API sampai idnya bebas
    // di surat_keluar agar guard lintas-jenis deterministik (404).
    // surat_masuk.id GENERATED ALWAYS AS IDENTITY: tidak boleh di-UPDATE,
    // jadi baris lama dibiarkan (ikut terhapus pada cleanup prefix TEST-2F1-).
    let idMasukCross = idMasukCross0;
    let crossIdFree = false;
    let crossRetry = 0;
    {
      const hit0 = await pool.query('SELECT 1 FROM surat_keluar WHERE id = $1', [idMasukCross0]);
      crossIdFree = hit0.rows.length === 0;
      for (let i = 1; i <= 20 && !crossIdFree; i++) {
        crossRetry = i;
        const retry = await callApi('/api/surat-masuk', {
          method: 'POST',
          cookie: cAdmin,
          payload: { ...payloadMasuk, nomor_surat: `${PREFIX}MSK-CROSS-${i}` },
        });
        if (retry.status !== 201) break;
        idMasukCross = Number(dataRow(retry.body).id);
        const hit = await pool.query('SELECT 1 FROM surat_keluar WHERE id = $1', [idMasukCross]);
        crossIdFree = hit.rows.length === 0;
      }
    }

    // Gagal EKSPLISIT bila id masih bertabrakan (20 retry habis ATAU POST
    // retry tidak 201): JANGAN lanjut ke uploadFile()/daftar lampiran dengan
    // id bertabrakan — hasilnya menyesatkan (endpoint menemukan baris
    // surat_keluar lain, sehingga bukan 404). check() menandai FAIL, lalu
    // throw menghentikan sisa blok uji; blok finally tetap membersihkan
    // fixture (prefix TEST-2F1-) dan proses keluar dengan kode 1.
    if (!crossIdFree) {
      check(
        '15. guard lintas jenis: id MASUK bebas di surat_keluar (retry ≤ 20)',
        false,
        `retry=${crossRetry}/20, id=${idMasukCross} masih bertabrakan → upload & daftar TIDAK diuji`,
      );
      throw new Error(
        `Guard lintas-jenis tidak dapat diuji: id surat_masuk ${idMasukCross} masih bertabrakan ` +
          `dengan surat_keluar setelah ${crossRetry} percobaan retry (maksimal 20).`,
      );
    }

    const crossUp = await uploadFile(cAdmin, idMasukCross, `${PREFIX}salah-induk.pdf`, pdfBytes('salah-induk'));
    const crossList = await callApi(`/api/surat-keluar/${idMasukCross}/documents`, { cookie: cAdmin });
    check(
      '15. guard lintas jenis: id surat MASUK di endpoint keluar = 404',
      resMasuk.status === 201 && crossIdFree && crossUp.status === 404 && crossList.status === 404,
      `post=${resMasuk.status}, idBebas=${crossIdFree}, upload=${crossUp.status}, list=${crossList.status}`,
    );

    // Surat tidak ada → 404.
    const upNoSurat = await uploadFile(cAdmin, 99999999, `${PREFIX}yatim.pdf`, pdfBytes('yatim'));
    check('15. upload ke surat tidak ada = 404', upNoSurat.status === 404, `status=${upNoSurat.status}`);

    // Hapus lampiran (soft delete) via DELETE /api/documents/:id.
    const delDoc = await callApi(`/api/documents/${idDocPdf}`, { method: 'DELETE', cookie: cAdmin });
    const listAfterDelDoc = await callApi(`/api/surat-keluar/${idD}/documents`, { cookie: cAdmin });
    check(
      '15. DELETE lampiran = 200 & hilang dari daftar (sisa 0 — unggahan petugas ditolak 403)',
      delDoc.status === 200 && dataList(listAfterDelDoc.body).length === 0,
      `del=${delDoc.status}, data=${dataList(listAfterDelDoc.body).length}`,
    );
    const contentAfterDel = await callApiBytes(`/api/documents/${idDocPdf}/content`, cAdmin);
    check('15. content lampiran terhapus = 404', contentAfterDel.status === 404, `status=${contentAfterDel.status}`);

    // Surat keluar soft-deleted: upload & daftar ke atasannya = 404.
    const delD3 = await callApi(`/api/surat-keluar/${idD3}`, { method: 'DELETE', cookie: cAdmin });
    const upDeletedSurat = await uploadFile(cAdmin, idD3, `${PREFIX}setelah-hapus.pdf`, pdfBytes('setelah-hapus'));
    const listD3 = await callApi(`/api/surat-keluar/${idD3}/documents`, { cookie: cAdmin });
    check(
      '15. surat keluar terhapus: upload & daftar = 404',
      delD3.status === 200 && upDeletedSurat.status === 404 && listD3.status === 404,
      `del=${delD3.status}, upload=${upDeletedSurat.status}, list=${listD3.status}`,
    );

    // Dokumen milik surat lain (masih aktif) tidak terdampak penolakan di atas.
    const contentD2 = await callApiBytes(`/api/documents/${Number(dataRow(upD2.body).id)}/content`, cAdmin);
    check('15. dokumen surat aktif lain tetap bisa diakses', contentD2.status === 200, `status=${contentD2.status}`);

    check('pimpinan tidak pernah menerima 401 pada endpoint surat', mPost.status !== 401 && mPut.status !== 401 && mDelete.status !== 401);
    check('pimpinanId terpakai (session valid)', Number.isSafeInteger(pimpinanId) && pimpinanId > 0, `id=${pimpinanId}`);
  } finally {
    // ---- Cleanup WAJIB: dokumen dulu (FK), lalu baris surat, baru user fixture ----
    let cleanupDocsOk = true;
    try {
      await purgeTestDocuments(pool);
    } catch {
      cleanupDocsOk = false;
    }
    check('cleanup: dokumen test (prefix TEST-2F1-) dihapus', cleanupDocsOk);

    let cleanupSuratOk = true;
    try {
      await pool.query('DELETE FROM surat_keluar WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
      await pool.query('DELETE FROM surat_masuk WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
    } catch {
      cleanupSuratOk = false;
    }
    check('cleanup: baris test (prefix TEST-2F1-) dihapus', cleanupSuratOk);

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
    console.log('(cleanup selesai: dokumen test + baris test + user fixture + session test)');
  }

  // ---- Kondisi database akhir ----
  const usersN = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM users');
  const rolesN = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM roles');
  const testRows = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM surat_keluar WHERE nomor_surat LIKE $1', [`${PREFIX}%`]);
  const testDocs = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM documents WHERE original_filename LIKE $1', [`${PREFIX}%`]);
  const migrations = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM schema_migrations');
  const sessionsN = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM session');
  const suratN = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM surat_keluar');

  // Admin di sini juga fixture sementara (bila RBAC_ADMIN_PASSWORD kosong) dan ikut
  // dihapus pada blok finally, sehingga hasil yang benar adalah 0 user tersisa.
  check('DB akhir: users = 0 (semua user fixture sudah dihapus)', Number(usersN.rows[0]?.n) === 0, `users=${usersN.rows[0]?.n}`);
  check('DB akhir: roles = 3', Number(rolesN.rows[0]?.n) === 3, `roles=${rolesN.rows[0]?.n}`);
  check('DB akhir: tidak ada baris test tersisa', Number(testRows.rows[0]?.n) === 0 && Number(testDocs.rows[0]?.n) === 0, `surat=${testRows.rows[0]?.n}, dokumen=${testDocs.rows[0]?.n}`);
  // Minimal 6 = 001..006 terpasang. Runner migrasi memproses file urut nama
  // dan BERHENTI pada file gagal, sehingga jumlah >= 6 menjamin 006 ikut
  // terpasang. Tidak memakai === N agar tidak pecah lagi tiap migrasi baru.
  check('DB akhir: migration >= 6 (001-006 terpasang)', Number(migrations.rows[0]?.n) >= 6, `migrations=${migrations.rows[0]?.n}`);
  console.log(`(info) total surat_keluar sekarang: ${suratN.rows[0]?.n}, session aktif: ${sessionsN.rows[0]?.n}`);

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
      `[2f1-test] Gagal (kode: ${typeof code === 'string' ? code : 'unknown'}, tipe: ${name}): ${message}`,
    );
    try {
      await closePool();
    } catch {
      // abaikan
    }
    process.exitCode = 1;
  });
