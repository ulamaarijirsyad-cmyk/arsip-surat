/**
 * Guardrail DATABASE_URL untuk SUITE INTEGRASI (Phase 4A).
 *
 * Latar: pernah ada insiden suite yang dijalankan TANPA DATABASE_URL
 * eksplisit; `config/env.ts` memuat .env secara otomatis (dotenv), sehingga
 * suite tersambung ke database UTAMA dan membuat fixture di sana. Guardrail
 * ini memastikan suite INTEGRASI tidak pernah bisa memakai .env sebagai
 * fallback dan hanya boleh menyentuh database uji yang diizinkan.
 *
 * Cara kerja:
 * 1. Saat modul ini dievaluasi, `process.env.DATABASE_URL` masih berisi
 *    HANYA nilai dari environment proses (command line/CI) — karena
 *    `dotenv/config` di config/env.ts baru berjalan ketika '../db/pool'
 *    dievaluasi. Snapshot disimpan di sini.
 *    ATURAN WAJIB: setiap suite integrasi mengimpor modul ini sebagai
 *    import PERTAMA (sebelum '../db/pool'), lalu memanggil
 *    requireTestDatabase() di awal main() SEBELUM query apa pun.
 * 2. requireTestDatabase() memvalidasi snapshot:
 *    - kosong / tidak ada  → GAGAL (pesan: .env bukan fallback suite)
 *    - tidak bisa di-parse / bukan skema postgresql:// → GAGAL aman
 *    - tidak menyebut nama database → GAGAL aman
 *    - nama database TIDAK berakhiran '_test' atau '_uji' → GAGAL aman
 * 3. Gagal = melempar Error; suite berhenti exit code 1 SEBELUM menyentuh
 *    database apa pun (pool bersifat lazy — tidak pernah terhubung).
 *
 * Tidak ada bypass. Pesan gagal AMAN: hanya menyebut nama database (bukan
 * kredensial, host, maupun nilai URL lengkap).
 *
 * Suite yang TIDAK memakai database (mis. test:storage) tidak perlu guard.
 * Unit test guard itu sendiri: npm run test:guard-unit (tanpa database).
 */

/** Snapshot SEBELUM dotenv — hanya environment proses yang diakui. */
const EXPLICIT_DATABASE_URL = process.env.DATABASE_URL;

/**
 * Nama database uji yang diizinkan: berakhiran '_test' atau '_uji',
 * dengan opsional suffix lanjutan '_...' (mis. siarsip_test,
 * siarsip_rilis_uji, siarsip_rilis_uji_2).
 */
const ALLOWED_DB_NAME = /(_test|_uji)(_[a-z0-9]+)*$/i;

/**
 * Validasi murni sebuah URL koneksi: melempar Error berpesan aman bila
 * bukan kandidat database uji yang diizinkan. Mengembalikan URL trim.
 * Dipakai requireTestDatabase() dan diuji langsung oleh test:guard-unit.
 */
export function assertTestDatabaseUrl(url: string | undefined): string {
  if (url === undefined || url.trim() === '') {
    throw new Error(
      'GUARD: DATABASE_URL tidak di-set pada proses ini. ' +
        'Suite integrasi wajib menerima DATABASE_URL secara EKSPLISIT dari environment proses ' +
        "(mis. PowerShell: $env:DATABASE_URL='postgresql://USER:PASS@HOST:5432/siarsip_test'). " +
        'File .env TIDAK dipakai sebagai fallback untuk suite. Tidak ada koneksi dibuat.',
    );
  }

  const trimmed = url.trim();

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      'GUARD: DATABASE_URL tidak dapat di-parse sebagai URL koneksi. ' +
        'Gagal aman — tidak ada koneksi dibuat.',
    );
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error(
      'GUARD: skema DATABASE_URL bukan postgresql://. Gagal aman — tidak ada koneksi dibuat.',
    );
  }

  let dbName: string;
  try {
    dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  } catch {
    throw new Error(
      'GUARD: nama database pada DATABASE_URL tidak valid (encoding rusak). ' +
        'Gagal aman — tidak ada koneksi dibuat.',
    );
  }

  if (dbName === '') {
    throw new Error(
      'GUARD: DATABASE_URL tidak menyebut nama database. Gagal aman — tidak ada koneksi dibuat.',
    );
  }

  if (!ALLOWED_DB_NAME.test(dbName)) {
    throw new Error(
      `GUARD: database "${dbName}" bukan database uji yang diizinkan. ` +
        "Nama database suite wajib berakhiran '_test' atau '_uji' " +
        '(mis. siarsip_test, siarsip_rilis_uji). Gagal aman — tidak ada koneksi dibuat.',
    );
  }

  return trimmed;
}

/**
 * Panggil di awal main() setiap suite integrasi, SEBELUM query apa pun.
 * Memvalidasi snapshot DATABASE_URL dari environment proses (bukan .env).
 * Melempar Error berpesan aman bila konfigurasi kosong/tidak aman.
 */
export function requireTestDatabase(): string {
  return assertTestDatabaseUrl(EXPLICIT_DATABASE_URL);
}
