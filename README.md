# SI-ARSIP

Sistem Informasi Arsip Surat berbasis web untuk kantor: pencatatan **Surat Masuk**,
**Surat Keluar**, **disposisi**, **lampiran dokumen**, dan **audit log** dengan tiga
level pengguna. Backend Express + PostgreSQL, frontend React + Vite; login memakai
sesi tersimpan di server (cookie HttpOnly — bukan token di browser).

## Fitur

- Autentikasi sesi server-side (PostgreSQL), rate limit login, dan audit login/logout.
- **Surat Masuk**: tambah/ubah/hapus (soft delete), pencarian & filter, pagination dari server.
- **Surat Keluar**: sama seperti Surat Masuk, plus tanggal kirim dan status TTE
  (Manual / Basah atau TTE Elektronik).
- **Disposisi** surat masuk: riwayat timeline + status tindak lanjut (menunggu/selesai).
- **Lampiran dokumen**: unggah PDF/JPG/PNG (deteksi magic bytes, maksimal 5 MB per file),
  pratinjau, unduh, dan hapus (soft delete). Nama file di server diacak (UUID).
- **Audit Log** (khusus admin): riwayat seluruh aktivitas tulis + login/logout,
  lengkap dengan pelaku, IP, dan hasil (berhasil/gagal/ditolak).
- **RBAC**: setiap endpoint dibatasi role; role dibaca dari database, bukan dari browser.

## Role pengguna

| Role     | Akses                                                                 |
|----------|-----------------------------------------------------------------------|
| admin    | Operasional penuh: kelola surat, disposisi, lampiran + akses Audit Log |
| petugas  | Baca saja (akun legacy — tidak lagi memperoleh izin tulis)             |
| pimpinan | Baca / monitoring                                                     |

## Prasyarat

- **Node.js 18, 20, atau 22+** (Vite 6 mensyaratkan `^18 || ^20 || >=22`; diuji dengan Node 24)
- **npm** (ikut terpasang dengan Node.js)
- **PostgreSQL** (lingkungan pengembangan saat ini menggunakan PostgreSQL 18)

## Instalasi

```powershell
git clone <url-repo> siarsip
cd siarsip
npm ci
Copy-Item .env.example .env
```

Lalu isi file `.env` dengan nilai mesin Anda (tabel berikut).

> **`.env` berisi konfigurasi rahasia** (antara lain `DATABASE_URL` beserta password
> database dan `SESSION_SECRET`). File ini **sudah masuk `.gitignore`** — jangan
> pernah membagikannya, mengunggahnya, atau meng-commit-nya. Yang boleh dibagikan
> adalah `.env.example` (hanya placeholder).

## Konfigurasi environment (`.env`)

| Variabel | Wajib | Keterangan / default |
|---|---|---|
| `DATABASE_URL` | Ya | `postgresql://USER:PASSWORD@HOST:5432/siarsip` |
| `SESSION_SECRET` | Ya | String acak ≥32 karakter; server menolak start bila kosong/pendek |
| `STORAGE_DIR` | Ya | Path **absolut** folder lampiran di luar repo, mis. `C:/siarsip-data/documents` |
| `STORAGE_TYPE` | Tidak | `local` (default) |
| `PORT` | Tidak | `3001` (default) — port API sekaligus hasil build frontend |
| `MAX_UPLOAD_MB` | Tidak | `5` (default) per file lampiran |
| `COOKIE_SECURE` | Tidak | `false` untuk LAN/HTTP; `true` bila diakses via HTTPS |
| `TRUST_PROXY` | Tidak | `false` untuk koneksi langsung; `true` bila di belakang reverse proxy/Railway |
| `DB_SSL` | Tidak | `false` (default); `true` bila PostgreSQL mensyaratkan TLS |
| `SESSION_MAX_AGE_SECONDS`, `LOGIN_RATE_LIMIT_*`, `BCRYPT_ROUNDS`, `DB_POOL_MAX`, `DB_CONNECTION_TIMEOUT_MS` | Tidak | Default sudah aman (lihat `server/src/config/env.ts`) |
| `RBAC_TEST_ROUTES` | — | Endpoint test RBAC; **jangan diaktifkan** di luar pengujian lokal |

## Migrasi database & admin pertama

```powershell
npm run db:migrate   # sekali per database; idempotent (migrasi 001-006)

# Buat akun pengguna — role: admin (operasional penuh) atau pimpinan (baca).
# Role divalidasi dua lapis: whitelist CLI + lookup tabel `roles`.
npm run user:create -- --role=admin      # akun Administrator
npm run user:create -- --role=pimpinan   # akun Pemimpin (akses baca)
```

`npm run user:create` interaktif (username, nama lengkap, password tersembunyi);
tanpa `--role`, role ditanyakan dengan default `admin`. Skrip lama
`npm run user:create-admin` tetap berlaku (sama dengan `user:create`).
Operasi **INSERT-satuan**: akun yang sudah ada tidak pernah diubah, diganti
role-nya, maupun dihapus. Jangan menulis password di layar, log, maupun catatan.

## Menjalankan aplikasi

**Pengembangan** (dua terminal):

```powershell
npm run server       # backend :3001 (npm run dev:server = mode watch)
npm run dev          # frontend Vite :3000 — proxy /api diteruskan ke :3001
```

Buka <http://localhost:3000>.

**Pemakaian nyata / produksi** (cukup satu proses):

```powershell
npm run build        # hasil build ke folder dist/
npm run server       # Express menyajikan dist/ + API di :3001
```

Buka <http://localhost:3001>, atau `http://<IP-server>:3001` dari mesin lain di jaringan lokal.

## Pengujian

```powershell
npm run lint            # type-check TypeScript
npm run build           # build produksi
npm run test:guard-unit # unit test guardrail database (tanpa server, tanpa database)
```

Suite integrasi (dijalankan satu per satu): `npm run test:rbac`, `test:surat-masuk`,
`test:surat-keluar`, `test:disposisi`, `test:documents`, `test:storage`, `test:audit`,
`test:audit-2h3`, `test:audit-2h4`, `test:audit-2h5`, `test:user-create`,
`test:pimpinan-dashboard`.

**Urutan menjalankan satu suite integrasi.** Hampir semua suite memanggil API
lewat HTTP, jadi **server uji harus sudah hidup** sebelum suite dijalankan
(tanpa server, suite berhenti dengan koneksi ditolak):

```powershell
# terminal 1 — server uji. DATABASE_URL diset EKSPLISIT pada proses ini
# (nilai contoh di bawah hanya placeholder — isi sendiri, jangan pakai .env).
$env:DATABASE_URL = 'postgresql://USER:PASSWORD@HOST:5432/siarsip_test'
$env:PORT = '3001'
$env:STORAGE_DIR = 'C:\path\di-luar-repo\storage-uji'   # folder sementara
$env:RBAC_TEST_ROUTES = 'true'                          # dibutuhkan test:rbac
npm run server

# terminal 2 — jalankan suite, lalu hentikan server
npm run test:rbac
```

Base URL bawaan tiap suite adalah `http://127.0.0.1:3001` — samakan dengan
`PORT` di atas, atau set `RBAC_TEST_BASE_URL`, `DOCS_TEST_BASE_URL`,
`AUDIT_TEST_BASE_URL`, `PIMPINAN_DASHBOARD_TEST_BASE_URL`. Dua suite tanpa
server: `test:storage` dan `test:user-create`.

> Suite memakai `DATABASE_URL` dari environment proses pengujian dan membuat fixture
> sementara. Arahkan selalu ke **database uji** (mis. `siarsip_test`), **bukan**
> database produksi, dan hentikan server pengujian setelah selesai.
>
> **Guardrail (Phase 4A):** suite integrasi menolak berjalan bila `DATABASE_URL`
> tidak di-set **eksplisit** pada proses (`.env` tidak dipakai sebagai fallback)
> atau nama database tidak berakhiran `_test`/`_uji`. Unit test guard-nya sendiri:
> `npm run test:guard-unit` (tanpa database, aman dijalankan kapan pun).

## Dokumentasi deployment

- **Jaringan lokal kantor (LAN)** — `DEPLOYMENT.md` bagian 8.
- **Cloud (Vercel + Railway)** — `DEPLOYMENT.md` bagian 1-5, termasuk peringatan
  placeholder `vercel.json`.
- **Langkah anggota tim (clone sampai menjalankan)** — `DEPLOYMENT.md` bagian 7.
