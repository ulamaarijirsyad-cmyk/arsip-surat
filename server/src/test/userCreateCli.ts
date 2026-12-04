import { requireTestDatabase } from './testDbGuard';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { closePool, getPool } from '../db/pool';

/**
 * Uji CLI pembuatan pengguna (Phase 2H-7) — BUKAN fitur produksi.
 *
 * Cara pakai:
 *   npm run test:user-create
 *
 * Suite ini TIDAK membutuhkan server berjalan: ia mengeksekusi
 * server/src/cli/createAdmin.ts sebagai child process
 * (node --import tsx) dengan DATABASE_URL yang sama dengan suite.
 * Arahkan DATABASE_URL ke database UJI — bukan produksi.
 *
 * Yang diverifikasi:
 *   A. --role=pimpinan & --role=admin membuat pengguna dengan role BENAR
 *      (diverifikasi lewat JOIN ke tabel roles — bukan teks output CLI).
 *   B. Kompatibilitas mundur: tanpa --role + EOF pada prompt role
 *      (pipeline 4 baris lama) → role default 'admin'.
 *   C. Role interaktif lewat pipe (baris ke-5 = 'pimpinan').
 *   D. Duplikat username → gagal (exit ≠ 0), jumlah baris TIDAK bertambah
 *      (bukti INSERT-only terhadap akun yang sudah ada).
 *   E. Role di luar whitelist (--role=boss) → gagal cepat, tanpa INSERT.
 *   F. Password TIDAK PERNAH muncul di stdout/stderr (input hidden).
 *   G. INSERT-only: selisih jumlah users = tepat jumlah fixture yang dibuat;
 *      setelah cleanup, jumlah kembali ke baseline.
 *
 * Cleanup (blok finally): DELETE semua fixture prefix 'ucreate-cli-'.
 * Fixture tidak pernah login → tidak ada baris audit/session yang menunjuk
 * ke mereka, sehingga DELETE tidak melanggar FK apa pun.
 *
 * Password uji dibuat ACAK per-run (randomBytes) — TIDAK ada kredensial
 * statis di source, dan tidak pernah dicetak ke layar mana pun.
 */

const PREFIX = 'ucreate-cli-';
const CLI_PATH = 'server/src/cli/createAdmin.ts';

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
}

/** Password acak per-run, memenuhi panjang minimum bcrypt CLI. */
function makePassword(): string {
  return `Cli${randomBytes(9).toString('hex')}#1`;
}

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Jalankan CLI sebagai child process; `input` dikirim ke stdin (pipe). */
function runCli(args: string[], input: string): CliResult {
  const res = spawnSync(process.execPath, ['--import', 'tsx', CLI_PATH, ...args], {
    input,
    encoding: 'utf8',
    timeout: 90_000,
    env: process.env, // DATABASE_URL suite diwariskan ke child
  });
  return { status: res.status, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

/** Susunan baris stdin: username, nama lengkap, password, konfirmasi, [role]. */
function pipeLines(username: string, fullName: string, password: string, roleLine?: string): string {
  const lines = [username, fullName, password, password];
  if (roleLine !== undefined) lines.push(roleLine);
  return `${lines.join('\n')}\n`;
}

async function countAll(): Promise<number> {
  const r = await getPool().query<{ n: number }>('SELECT count(*)::int AS n FROM users');
  return r.rows[0]?.n ?? -1;
}

async function countOf(username: string): Promise<number> {
  const r = await getPool().query<{ n: number }>(
    'SELECT count(*)::int AS n FROM users WHERE username = $1',
    [username],
  );
  return r.rows[0]?.n ?? -1;
}

/** Role tersimpan (via JOIN roles) — diverifikasi dari DATABASE, bukan output. */
async function roleOf(username: string): Promise<string | null> {
  const r = await getPool().query<{ name: string | null }>(
    `SELECT r.name FROM users u JOIN roles r ON r.id = u.role_id WHERE u.username = $1`,
    [username],
  );
  return r.rows[0]?.name ?? null;
}

async function cleanupFixtures(): Promise<void> {
  await getPool().query('DELETE FROM users WHERE username LIKE $1', [`${PREFIX}%`]);
}

async function main(): Promise<void> {
  requireTestDatabase(); // 4A: tolak berjalan tanpa DATABASE_URL uji eksplisit
  // Sisa run sebelumnya (mis. suite pernah crash) — prefix milik suite ini.
  await cleanupFixtures();
  const baseline = await countAll();

  try {
    const pw = makePassword();

    // ---- A. --role=pimpinan ----
    const uPimpinan = `${PREFIX}pimpinan`;
    const a = runCli(['--role=pimpinan'], pipeLines(uPimpinan, 'CLI Pimpinan Uji', pw));
    check('A1. --role=pimpinan exit 0', a.status === 0, `status=${a.status}`);
    check(
      'A2. role tersimpan = pimpinan (via JOIN roles)',
      (await roleOf(uPimpinan)) === 'pimpinan',
      `role=${await roleOf(uPimpinan)}`,
    );

    // ---- B. --role=admin ----
    const uAdmin = `${PREFIX}admin`;
    const b = runCli(['--role=admin'], pipeLines(uAdmin, 'CLI Admin Uji', pw));
    check('B1. --role=admin exit 0', b.status === 0, `status=${b.status}`);
    check(
      'B2. role tersimpan = admin (via JOIN roles)',
      (await roleOf(uAdmin)) === 'admin',
      `role=${await roleOf(uAdmin)}`,
    );

    // ---- C. Kompatibilitas mundur: pipeline lama 4 baris, tanpa --role ----
    // EOF pada prompt role = kosong = default 'admin' (perilaku lama utuh).
    const uCompat = `${PREFIX}compat`;
    const c = runCli([], pipeLines(uCompat, 'CLI Compat Uji', pw));
    check('C1. pipeline lama (4 baris) exit 0', c.status === 0, `status=${c.status}`);
    check(
      'C2. role default = admin tanpa --role',
      (await roleOf(uCompat)) === 'admin',
      `role=${await roleOf(uCompat)}`,
    );

    // ---- D. Role interaktif lewat pipe (baris ke-5) ----
    const uInter = `${PREFIX}interaktif`;
    const d = runCli([], pipeLines(uInter, 'CLI Interaktif Uji', pw, 'pimpinan'));
    check('D1. prompt role interaktif exit 0', d.status === 0, `status=${d.status}`);
    check(
      'D2. role tersimpan = pimpinan (via JOIN roles)',
      (await roleOf(uInter)) === 'pimpinan',
      `role=${await roleOf(uInter)}`,
    );

    // ---- E. Duplikat username → gagal, tanpa menambah/mengubah baris ----
    const e = runCli(['--role=pimpinan'], pipeLines(uPimpinan, 'CLI Duplikat Uji', pw));
    check('E1. duplikat username exit ≠ 0', e.status !== 0, `status=${e.status}`);
    check('E2. pesan aman "sudah digunakan"', e.stderr.includes('sudah digunakan'));
    check('E3. jumlah baris username tetap 1 (tidak diduplikasi)', (await countOf(uPimpinan)) === 1);

    // ---- F. Role di luar whitelist → gagal cepat, tanpa INSERT ----
    const uInvalid = `${PREFIX}invalid`;
    const f = runCli(['--role=boss'], pipeLines(uInvalid, 'CLI Invalid Uji', pw));
    check('F1. --role=boss exit ≠ 0', f.status !== 0, `status=${f.status}`);
    check('F2. gagal sebelum prompt username (fail-fast)', !f.stdout.includes('Username:'));
    check('F3. pesan aman menyebut pilihan role', f.stderr.includes('tidak didukung'));
    check('F4. tidak ada user dibuat', (await countOf(uInvalid)) === 0);

    // ---- G. Password tidak pernah bocor ke output CLI ----
    const leaked = [a, b, c, d].some(
      (r) => r.stdout.includes(pw) || r.stderr.includes(pw),
    );
    check('G1. password tidak muncul di stdout/stderr (input hidden)', !leaked);

    // ---- H. INSERT-only: selisih = tepat 4 fixture ----
    const after = await countAll();
    check(
      'H1. jumlah users = baseline + 4 (INSERT-only)',
      after === baseline + 4,
      `baseline=${baseline} sesudah=${after}`,
    );
  } finally {
    // Cleanup selalu berjalan (termasuk saat ada exception di tengah tes).
    await cleanupFixtures();
    check(
      'H2. setelah cleanup, jumlah users kembali ke baseline',
      (await countAll()) === baseline,
      `baseline=${baseline} kini=${await countAll()}`,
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
      await cleanupFixtures(); // jaring pengaman ekstra bila finally terlewat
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
