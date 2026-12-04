import { assertTestDatabaseUrl, requireTestDatabase } from './testDbGuard';

/**
 * Unit test guardrail DATABASE_URL (Phase 4A) — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   npm run test:guard-unit
 *
 * Suite ini TIDAK membutuhkan database, server, maupun dotenv: ia hanya
 * menguji fungsi murni assertTestDatabaseUrl() + perilaku snapshot
 * requireTestDatabase() sesuai environment proses. Karena itu unit test
 * ini AMAN dijalankan kapan pun tanpa DATABASE_URL.
 *
 * Tiga keadaan yang dibuktikan (sesuai target 4A):
 *   1. Konfigurasi KOSONG      → gagal aman dengan pesan jelas.
 *   2. Konfigurasi TIDAK AMAN  → gagal aman (string rusak, skema salah,
 *                                tanpa nama db, nama db non-uji) DAN
 *                                pesan TIDAK PERNAH membocorkan password.
 *   3. Konfigurasi uji VALID   → diterima (siarsip_test, siarsip_rilis_uji,
 *                                bentuk bersuffix '_uji_2').
 */

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
}

interface ThrowExpectation {
  /** Substring yang HARUS ada di pesan error. */
  contains: readonly string[];
  /** Substring yang TIDAK BOLEH ada (properti keamanan pesan). */
  notContains?: readonly string[];
}

/**
 * Jalankan fn, harapkan melempar. Memverifikasi pesan memuat `contains`
 * dan TIDAK memuat `notContains` (bukti pesan aman tanpa kredensial).
 */
function expectThrow(name: string, fn: () => unknown, exp: ThrowExpectation): void {
  try {
    fn();
    check(name, false, 'TIDAK melempar (seharusnya gagal)');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const punyaContains = exp.contains.every((s) => message.includes(s));
    const bocor = (exp.notContains ?? []).filter((s) => message.includes(s));
    check(
      name,
      punyaContains && bocor.length === 0,
      punyaContains && bocor.length === 0
        ? `pesan aman, memuat "${exp.contains[0]}"`
        : `contains=${punyaContains} bocor=[${bocor.join(',')}]`,
    );
  }
}

function expectOk(name: string, url: string, expectedSuffixDb: string): void {
  try {
    const result = assertTestDatabaseUrl(url);
    const dbName = new URL(result).pathname.replace(/^\//, '');
    check(name, result === url.trim() && dbName === expectedSuffixDb, `db=${dbName}`);
  } catch (err) {
    check(name, false, `seharusnya valid, malah melempar: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// ---------------------------------------------------------------------------
// 1. Konfigurasi KOSONG
// ---------------------------------------------------------------------------

expectThrow('U1. undefined → gagal aman, pesan menyebut tidak di-set',
  () => assertTestDatabaseUrl(undefined),
  // Catatan: pesan boleh memuat CONTOH placeholder 'postgresql://USER:PASS@...'
  // sebagai panduan — yang dilarang adalah membocorkan NILAI nyata (tidak ada
  // nilai nyata pada input undefined; properti bocor diuji pada U6-U9).
  { contains: ['tidak di-set', '.env TIDAK dipakai'] });

expectThrow('U2. string kosong → gagal aman',
  () => assertTestDatabaseUrl(''),
  { contains: ['tidak di-set'] });

expectThrow('U3. whitespace saja → gagal aman',
  () => assertTestDatabaseUrl('   '),
  { contains: ['tidak di-set'] });

// ---------------------------------------------------------------------------
// 2. Konfigurasi TIDAK AMAN — pesan tidak boleh membocorkan password
// ---------------------------------------------------------------------------

expectThrow('U4. tanpa skema (siarsip_test) → gagal parse',
  () => assertTestDatabaseUrl('siarsip_test'),
  { contains: ['tidak dapat di-parse'] });

expectThrow('U5. skema salah (ftp://) → ditolak',
  () => assertTestDatabaseUrl('ftp://host/siarsip_test'),
  { contains: ['bukan postgresql://'] });

expectThrow('U6. tanpa nama database → ditolak, TANPA bocorkan password',
  () => assertTestDatabaseUrl('postgresql://user:rahasia123@host:5432/'),
  { contains: ['tidak menyebut nama database'], notContains: ['rahasia123', 'user'] });

expectThrow('U7. nama db non-uji (siarsip!) → ditolak, TANPA bocorkan password',
  () => assertTestDatabaseUrl('postgresql://user:rahasia123@host:5432/siarsip'),
  { contains: ['bukan database uji yang diizinkan', 'siarsip'], notContains: ['rahasia123', 'user@'] });

expectThrow('U8. nama db mirip-uji (siarsip_testx) → ditolak (harus suffix persis)',
  () => assertTestDatabaseUrl('postgresql://user:rahasia123@host:5432/siarsip_testx'),
  { contains: ['bukan database uji yang diizinkan'], notContains: ['rahasia123'] });

expectThrow('U9. encoding rusak pada nama db → gagal aman',
  () => assertTestDatabaseUrl('postgresql://user:rahasia123@host:5432/si%2'),
  { contains: ['encoding rusak'], notContains: ['rahasia123'] });

// ---------------------------------------------------------------------------
// 3. Konfigurasi uji VALID
// ---------------------------------------------------------------------------

expectOk('U10. siarsip_test diterima', 'postgresql://user:pass@host:5432/siarsip_test', 'siarsip_test');
expectOk('U11. siarsip_rilis_uji diterima', 'postgresql://user:pass@host:5432/siarsip_rilis_uji', 'siarsip_rilis_uji');
expectOk('U12. suffix lanjutan _uji_2 diterima + trim', '  postgresql://user:pass@host:5432/siarsip_rilis_uji_2  ', 'siarsip_rilis_uji_2');

// ---------------------------------------------------------------------------
// 4. Perilaku snapshot requireTestDatabase() pada proses unit ini
// ---------------------------------------------------------------------------

const envAda =
  typeof process.env.DATABASE_URL === 'string' && process.env.DATABASE_URL.trim() !== '';

if (!envAda) {
  // Dijalankan tanpa DATABASE_URL (kondisi normal unit test ini) → wajib gagal.
  expectThrow('U13. snapshot kosong (unit dijalankan tanpa env) → requireTestDatabase melempar',
    () => requireTestDatabase(),
    { contains: ['tidak di-set'] });
} else {
  // Bila kelak dijalankan dengan env eksplisit, snapshot harus lolos validasi.
  try {
    requireTestDatabase();
    check('U13. snapshot terisi (env eksplisit) → requireTestDatabase lolos', true);
  } catch (err) {
    check('U13. snapshot terisi (env eksplisit) → requireTestDatabase lolos', false,
      err instanceof Error ? err.message : String(err));
  }
}

console.log(`\nRingkasan: ${passed} PASS, ${failed} FAIL`);
if (failed > 0) process.exitCode = 1;
