import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
  hashPassword,
} from '../auth/password';
import { DatabaseNotConfiguredError, closePool, getPool } from '../db/pool';
import { createCliPrompter } from './prompt';

/**
 * PHASE 2C-2 — Bootstrap pengguna awal (CLI lokal).
 *
 * Jalankan:
 *   npm run user:create                      # ditanya role (kosong = admin)
 *   npm run user:create -- --role=admin      # admin, tanpa prompt role
 *   npm run user:create -- --role=pimpinan   # Pemimpin (akses baca)
 *   npm run user:create-admin                # alias lama → sama dengan user:create
 *
 * Prinsip:
 * - BUKAN endpoint HTTP, BUKAN dijalankan saat server start.
 * - INSERT-SATUAN: akun yang sudah ada TIDAK PERNAH diubah, diganti
 *   role-nya, maupun dihapus — ada cek duplikat + UNIQUE constraint.
 * - Password hanya diminta interaktif (input hidden), tidak pernah
 *   ditulis ke source code, log, maupun output CLI.
 * - Hash bcrypt memakai utility Phase 2C-1 (hashPassword) — tanpa
 *   implementasi hashing kedua.
 * - Role divalidasi dua lapis: whitelist CLI (admin | pimpinan) DAN
 *   lookup ke tabel roles berdasarkan NAME, TIDAK hardcode ID.
 *   ('petugas' sengaja tidak dapat dibuat — role legacy read-only.)
 * - Proses INSERT dibungkus transaksi (BEGIN/COMMIT/ROLLBACK).
 * - Semua query memakai parameterized query.
 */

/** Error dengan pesan yang AMAN ditampilkan ke pengguna CLI. */
class CliError extends Error {}

/** Format username yang aman & sederhana (sesuai kolom varchar(50)). */
const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,50}$/;

/**
 * Role yang BOLEH dibuat CLI ini (kebijakan akses 2H-6/2H-7):
 * admin (operasional penuh) dan pimpinan (akses baca). 'petugas' sengaja
 * TIDAK dicantumkan — role legacy read-only, bukan hasil pembuatan baru.
 */
const CLI_ROLE_CHOICES = ['admin', 'pimpinan'] as const;
type CliRoleName = (typeof CLI_ROLE_CHOICES)[number];

/**
 * Baca role dari argumen `--role=X` atau `--role X`.
 * Mengembalikan null bila tidak ada argumen role (→ ditanya interaktif,
 * default 'admin' — kompatibilitas mundur `user:create-admin` lama).
 * Nilai di luar whitelist langsung menggagalkan proses SEBELUM ada
 * prompt/pertanyaan lain (fail-fast, pesan aman tanpa detail database).
 */
function parseRoleArgv(argv: readonly string[]): CliRoleName | null {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (typeof arg !== 'string') continue;
    const inline = arg.startsWith('--role=') ? arg.slice('--role='.length) : null;
    const value = inline ?? (arg === '--role' ? argv[i + 1] : undefined);
    if (value === undefined) continue;
    const normalized = value.trim().toLowerCase();
    if (!(CLI_ROLE_CHOICES as readonly string[]).includes(normalized)) {
      fail(`Role "${value}" tidak didukung. Pilihan: ${CLI_ROLE_CHOICES.join(', ')}.`);
    }
    return normalized as CliRoleName;
  }
  return null;
}

const MAX_FULL_NAME_LENGTH = 150;

function fail(message: string): never {
  throw new CliError(message);
}

/** Ringkasan error yang aman ditampilkan (hanya kode & tipe). */
function safeErrorSummary(err: unknown): string {
  const code = (err as { code?: unknown } | undefined)?.code;
  const name = err instanceof Error ? err.name : 'UnknownError';
  return `kode: ${typeof code === 'string' ? code : 'unknown'}, tipe: ${name}`;
}

function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: unknown } | undefined)?.code === '23505';
}

async function main(): Promise<void> {
  const prompter = createCliPrompter();

  try {
    console.log('=== SI-ARSIP — Buat Pengguna ===');
    console.log('Password hanya diproses sebagai hash bcrypt dan tidak ditampilkan.\n');

    // Role dari argumen (--role) → tanpa prompt; tanpa argumen → ditanya
    // di AKHIR urutan (setelah password) agar pipeline lama yang hanya
    // mengirim 4 baris (user/nama/pass/konfirmasi) tetap sah: EOF pada
    // prompt role = kosong = default 'admin'.
    const roleFromArgv = parseRoleArgv(process.argv.slice(2));

    // ---- 1. Username ----
    const username = (await prompter.ask('Username: ')).trim();
    if (!USERNAME_PATTERN.test(username)) {
      fail(
        'Username tidak valid. Gunakan 3-50 karakter terdiri dari huruf (a-z/A-Z), angka, titik, underscore, atau dash.',
      );
    }

    // ---- 2. Nama lengkap ----
    const fullName = (await prompter.ask('Nama lengkap: ')).trim();
    if (fullName.length === 0 || fullName.length > MAX_FULL_NAME_LENGTH) {
      fail(`Nama lengkap wajib diisi (maksimal ${MAX_FULL_NAME_LENGTH} karakter).`);
    }

    // ---- 3. Password (hidden) ----
    const password = await prompter.ask('Password: ', { hidden: true });
    if (password.length === 0) {
      fail('Password tidak boleh kosong.');
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      fail(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
    }
    if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      fail(`Password maksimal ${MAX_PASSWORD_BYTES} byte (batas bcrypt).`);
    }

    // ---- 4. Konfirmasi password (hidden) ----
    const confirmation = await prompter.ask('Konfirmasi password: ', { hidden: true });
    if (confirmation !== password) {
      fail('Konfirmasi password tidak sama dengan password.');
    }

    // ---- 5. Role pengguna (validasi ganda: whitelist CLI + lookup DB) ----
    let roleName: CliRoleName;
    if (roleFromArgv !== null) {
      roleName = roleFromArgv;
      console.log(`Role (dari --role): ${roleName}`);
    } else {
      const rawRole = (
        await prompter.ask(`Role [${CLI_ROLE_CHOICES.join('/')}] (kosong = admin): `)
      )
        .trim()
        .toLowerCase();
      if (rawRole === '') {
        roleName = 'admin'; // default kompatibel dengan perilaku lama
      } else if ((CLI_ROLE_CHOICES as readonly string[]).includes(rawRole)) {
        roleName = rawRole as CliRoleName;
      } else {
        fail(`Role "${rawRole}" tidak didukung. Pilihan: ${CLI_ROLE_CHOICES.join(', ')}.`);
      }
    }

    // Hash SEBELUM transaksi: bcrypt CPU-bound, jangan menahan koneksi transaksi.
    // (memakai utility Phase 2C-1; plaintext tidak pernah dicetak/di-log)
    const passwordHash = await hashPassword(password);

    // ---- 6. Transaksi: lookup role → cek duplikat → INSERT → COMMIT ----
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');

      const roleResult = await client.query<{ id: string }>(
        'SELECT id FROM roles WHERE name = $1',
        [roleName],
      );
      const roleRow = roleResult.rows[0];
      if (!roleRow) {
        fail(
          `Role "${roleName}" tidak ditemukan di tabel roles. Proses dibatalkan, tidak ada user dibuat.`,
        );
      }

      const duplicate = await client.query('SELECT 1 FROM users WHERE username = $1', [username]);
      if (duplicate.rows.length > 0) {
        fail('Username sudah digunakan. Tidak ada user baru yang dibuat.');
      }

      // created_at/updated_at memakai default database; last_login_at tetap NULL.
      await client.query(
        'INSERT INTO users (role_id, username, password_hash, full_name, is_active) VALUES ($1, $2, $3, $4, TRUE)',
        [Number(roleRow.id), username, passwordHash, fullName],
      );

      await client.query('COMMIT');
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Koneksi bermasalah — biarkan; error asli yang dilaporkan di bawah.
      }

      if (err instanceof CliError) throw err;
      if (isUniqueViolation(err)) {
        fail('Username sudah digunakan. Tidak ada user baru yang dibuat.');
      }
      if (err instanceof DatabaseNotConfiguredError) {
        fail('DATABASE_URL belum dikonfigurasi di file .env.');
      }
      throw new CliError(
        `Gagal membuat pengguna (${safeErrorSummary(err)}). Tidak ada perubahan yang tersimpan.`,
      );
    } finally {
      client.release(); // koneksi SELALU dikembalikan ke pool
    }

    console.log(`\nPengguna berhasil dibuat: username="${username}", role="${roleName}".`);
    console.log('Role divalidasi dari tabel roles (lookup by name) — bukan hardcode ID.');
    console.log('Password disimpan sebagai hash bcrypt (plaintext tidak disimpan).');
    console.log('Login tersedia di POST /api/auth/login.');
  } finally {
    prompter.close();
  }
}

main()
  .then(async () => {
    await closePool();
  })
  .catch(async (err: unknown) => {
    if (err instanceof CliError) {
      console.error(`[gagal] ${err.message}`);
    } else if (err instanceof DatabaseNotConfiguredError) {
      console.error('[gagal] DATABASE_URL belum dikonfigurasi di file .env.');
    } else {
      // Jangan tampilkan pesan error mentah (bisa memuat detail koneksi).
      console.error(`[gagal] Terjadi kesalahan (${safeErrorSummary(err)}).`);
    }
    try {
      await closePool();
    } catch {
      // Abaikan: pool mungkin belum terbentuk.
    }
    process.exitCode = 1;
  });
