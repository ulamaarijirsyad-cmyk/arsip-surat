# Panduan Deployment SI-ARSIP (LAN kantor, Vercel + Railway)

Dokumen ini adalah **rencana persiapan** — BELUM ada deployment yang dijalankan.
Seluruh langkah berbayar/migrasi produksi menunggu persetujuan pemilik proyek.
Panduan **deployment jaringan lokal (LAN kantor)** ada di bagian 8 — bisa
dijalankan langsung tanpa layanan berbayar/cloud, tetapi tetap menunggu jadwal
& persetujuan yang sama untuk migrasi dan pembuatan admin.

## 1. Arsitektur target

- **Frontend**: Vercel (static build `dist/`, hasil `npm run build`).
- **Backend + PostgreSQL**: Railway (Express + Railway Postgres plugin).
- **Sesi**: cookie browser `siarsip.sid` (HttpOnly, SameSite=Lax, Secure).
  Frontend memanggil API dengan path relatif `/api/...` (`src/lib/api.ts`,
  `credentials: 'same-origin'`) — JANGAN diubah.

### Pilihan topologi (menunggu keputusan)

| Opsi | Deskripsi | Konsekuensi |
|---|---|---|
| **A. Same-origin via proxy Vercel** (disiapkan) | `vercel.json` me-rewrite `/api/*` ke URL Railway. Browser hanya mengenal origin Vercel. | Tanpa perubahan kode; cookie Lax berfungsi; TANPA CORS. **Batas payload Vercel ±4,5 MB** → lampiran 4,5–5 MB berisiko ditolak proxy. Mitigasi: set `MAX_UPLOAD_MB=4` di Railway agar konsisten, atau terima batas tersebut. |
| **B. Single-host Railway** (alternatif paling sederhana) | Express sudah menyajikan `dist/` (app.ts) — frontend & API di 1 origin Railway. Vercel dilewati. | Tanpa proxy = tanpa batas 4,5 MB; nol konfigurasi cookie/CORS. Vercel bisa menyusul. |
| **C. Split-origin langsung** (tidak direkomendasikan) | Frontend Vercel → API Railway lintas origin. | Butuh perubahan kode: CORS allowlist, `SameSite=None; Secure`, `credentials: 'include'`, basis API absolut. Permukaan serangan & kompleksitas lebih besar. |

### Catatan file konfigurasi (baca sebelum deploy)

**`railway.json`** — build: `npm ci --include=dev && npm run build`; deploy: `npm run server`.

- `npm run server` menjalankan `tsx server/src/server.ts`, dan `tsx` saat ini terdaftar di **devDependencies** (`package.json`). Build command di atas memang menginstal dev dependencies, sehingga `tsx` tersedia pada image build dan proses deploy bisa berjalan. Ketergantungan ini rapuh: bila kelak dev dependencies di-*prune* atau builder diganti, server **tidak bisa start**. Jangan menghapus `--include=dev` tanpa mengubah cara server dijalankan (mis. membundelnya via esbuild). Verifikasi setiap deploy lewat `healthcheckPath` `/api/health`.

**`vercel.json`** — masih berisi **placeholder** pada aturan rewrite `/api/(.*)`:
`https://SIARSIP-RAILWAY.up.railway.app/api/$1`.

- **JANGAN deploy frontend ke Vercel** sebelum placeholder diganti dengan URL backend Railway yang sebenarnya (langkah pada §5 butir 3). Tanpa penggantian itu, setiap panggilan `/api/*` dari browser Vercel gagal (login dan seluruh fitur mati) tanpa pesan yang jelas di sisi pengguna.
- Jangan mengarang/menebak URL backend di file ini — isi nilai sebenarnya hanya setelah URL Railway tercatat.
- Opsi B (single-host Railway) **tidak memerlukan Vercel sama sekali**: biarkan `vercel.json` apa adanya dan jangan mengaktifkan proyek Vercel.

## 2. Environment variables (NAMA variabel saja — isi nilai di dashboard Railway/Vercel, bukan di git)

| Variabel | Nilai / panduan | Wajib? |
|---|---|---|
| `DATABASE_URL` | Otomatis dari Railway Postgres plugin | Ya (otomatis) |
| `SESSION_SECRET` | String acak ≥32 karakter; generate: `[Convert]::ToBase64String((New-Object Byte[] 48 \| ForEach-Object { Get-Random -Maximum 256 }))` | Ya |
| `COOKIE_SECURE` | `true` (akses via HTTPS) | Ya |
| `TRUST_PROXY` | `true` — **wajib di Railway**: tanpa ini rate limit login jadi kuota global semua pengguna dan `audit_logs.ip_address` mencatat IP proxy | Ya |
| `STORAGE_TYPE` | `local` | Ya |
| `STORAGE_DIR` | Path absolut di dalam volume Railway, mis. `/data/siarsip/documents` (harus absolut; bukan root proyek/bukan `dist/` — server menolak start) | Ya |
| `MAX_UPLOAD_MB` | `5` — default backend **dan** angka yang dipatok frontend (`src/lib/documents.ts`). Keputusan akhir tetap di server: file yang melampaui batas server **selalu ditolak (413)** meski lolos pemeriksaan awal UI | Opsional (default 5) |
| `RBAC_TEST_ROUTES` | **Jangan diatur** (harus tetap `false` di produksi) | Tidak |
| `PORT` | Disediakan otomatis oleh Railway | Tidak |
| `DB_SSL` | `true` bila kode server yang harus mengaktifkan TLS ke PostgreSQL. **Default `false` = TLS TIDAK aktif dari sisi kode** — lihat "Catatan SSL PostgreSQL" di bawah tabel | Wajib diverifikasi |
| `DB_POOL_MAX`, `SESSION_MAX_AGE_SECONDS`, `LOGIN_RATE_LIMIT_*`, `BCRYPT_ROUNDS` | Opsional — default di `server/src/config/env.ts` sudah aman | Tidak |

Variabel frontend Vercel: tidak diperlukan untuk Opsi A/B (API path relatif).

### Catatan SSL PostgreSQL (akurat sesuai `server/src/db/pool.ts`)

- Kode server mengaktifkan TLS ke database **hanya bila `DB_SSL=true`** (properti `ssl: true` pada konfigurasi `pg`). Default `false` berarti **kode tidak meminta TLS** — jangan menganggapnya "aman secara default".
- TLS juga bisa berasal dari `DATABASE_URL`: `pg` memproses parameter `sslmode` di connection string. Mode `sslmode=require` mengaktifkan TLS **tanpa verifikasi sertifikat** (`rejectUnauthorized=false`) — mode kompatibilitas, **bukan** jaminan verifikasi sertifikat.
- Perilaku akhirnya adalah gabungan `DB_SSL`, isi `DATABASE_URL`, dan cara `pg` memproses `sslmode`. Karena itu jangan berasumsi: ikuti **dokumentasi SSL milik penyedia database** (Railway) untuk nilai yang didukung, lalu lakukan **uji koneksi nyata setelah deployment** — daftarnya ada pada verifikasi publik §5 butir 4 (`GET /api/health/db` harus `200`).
- Bila koneksi database gagal (mis. `503`), periksa kombinasi di atas lebih dulu sebelum menyelidiki hal lain.

## 3. Volume penyimpanan (persisten)

1. Buat Volume di Railway service backend, mount ke `/data`.
2. Set `STORAGE_DIR=/data/siarsip/documents`.
3. Jangan mengandalkan filesystem sementara container — **file hilang saat redeploy tanpa volume**.
4. `STORAGE_DIR` wajib berupa path **absolut** di dalam volume. Server menolak start (`server/src/server.ts`) bila nilainya kosong, relatif, sama dengan root proyek, atau berada di dalam `dist/` — gagal start ini disengaja agar konfigurasi salah ketahuan sebelum menerima trafik.
5. **Verifikasi volume dilakukan di satu tempat saja** — langkah "upload lampiran → redeploy → lampiran tetap bisa dibuka lagi" dicantumkan pada daftar verifikasi publik §5 butir 4. Jalankan di sana setelah deploy pertama; bila file hilang setelah redeploy, berarti volume belum ter-mount atau `STORAGE_DIR` menunjuk ke filesystem sementara.

## 4. Migrasi database (terkontrol — butuh persetujuan)

1. Jalankan **sekali** setelah Postgres tersedia & `DATABASE_URL` terpasang:
   `npm run db:migrate` (menjalankan migration 001–006, idempotent).
2. Verifikasi: `SELECT count(*) FROM schema_migrations;` = 6.
3. Buat akun admin awal: `npm run user:create-admin` (CLI interaktif; jangan log password).
4. Jangan menjalankan migrasi lagi tanpa perubahan skema yang direncanakan.

## 5. Langkah deploy (menunggu persetujuan)

1. Railway: buat project → service dari repo → Postgres plugin → volume `/data`
   → set env vars (tabel §2) → deploy (memakai `railway.json`).
2. Catat URL backend (mis. `https://siarsip.up.railway.app`).
3. **Opsi A**: ganti placeholder `SIARSIP-RAILWAY` di `vercel.json` dengan URL
   backend tersebut (lihat "Catatan file konfigurasi" pada §1 — **Vercel tidak
   boleh diaktifkan sebelum placeholder ini diganti**), lalu deploy frontend ke
   Vercel (framework Vite otomatis).
   **Opsi B**: lewati Vercel; akses via URL Railway (Express menyajikan `dist/`).
4. Verifikasi publik (WAJIB sebelum menyatakan online):
   - `GET /api/health` → 200; `/api/health/db` → 200 (200 di endpoint kedua
     membuktikan koneksi database **termasuk TLS** bekerja — lihat §2,
     "Catatan SSL PostgreSQL").
   - Login ketiga role (admin/petugas/pimpinan) + halaman login menolak kredensial salah.
   - CRUD surat masuk/keluar (admin), disposisi (admin), read-only (petugas/pimpinan).
   - Upload → preview → download PDF; file masuk volume persisten; **redeploy lalu
     buka lagi lampiran yang sama** (syarat volume, §3 butir 3–4).
   - Audit log hanya untuk admin (menu & endpoint 403 untuk role lain).
   - `Set-Cookie: siarsip.sid` bertanda `HttpOnly; Secure; SameSite=Lax`.

## 6. Keamanan produksi yang sudah melekat di kode

- Password bcrypt (12 karakter minimum, dummy-verify anti timing-oracle).
- Session server-side PostgreSQL; regenerate saat login (anti fixation).
- Rate limit login 10/900 detik per IP (`TRUST_PROXY=true` membuat IP akurat).
- Parameterized query di seluruh route; validasi input terpusat.
- Upload: magic-byte check, maksimal `MAX_UPLOAD_MB`, nama file UUID (server).
- Audit log append-only + snapshot actor + FK `ON DELETE SET NULL` (jejak tetap ada).
- Respons error generik (tanpa stack/detail DB); `X-Powered-By` nonaktif;
  header `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: same-origin`.

## 7. Langkah anggota tim (menarik & menjalankan versi terbaru)

```powershell
git clone <url-repo> siarsip
cd siarsip
npm ci
Copy-Item .env.example .env   # lalu isi nilai nyata di .env LOKAL (tidak pernah di-commit)
npm run db:migrate            # sekali, butuh DATABASE_URL valid
npm run dev                   # frontend :3000 (proxy ke backend)
npm run server                # backend :3001 (atau npm run dev:server utk watch)
npm run lint                  # verifikasi sebelum push (type-check)
npm run build                 # verifikasi sebelum push (build produksi)
```

Dua perintah terakhir dipisah menjadi baris tersendiri agar bisa dijalankan di
Windows PowerShell 5.1 (yang belum mendukung operator `&&`).

File yang AMAN di-commit: source code, `package.json`, `vercel.json`,
`railway.json`, `.env.example` (hanya placeholder), `DEPLOYMENT.md`.
File yang TIDAK BOLEH di-commit (sudah masuk `.gitignore`): `.env*`
(kecuali `.env.example`), `/storage/`, `/storage-local/`, `dist/`,
`node_modules/`, `*.log`.

## 8. Deployment jaringan lokal (LAN kantor)

Skenario: **satu mesin kantor menjadi server**, seluruh staf mengakses lewat
browser di jaringan yang sama. Tanpa Vercel/Railway dan tanpa koneksi internet —
Express sudah menyajikan API sekaligus build frontend (`server/src/app.ts`
m-mount `dist/` + SPA fallback).

### 8.1 Arsitektur

- **Mesin server**: PostgreSQL + `npm run server` (Express di `PORT`, default
  3001) yang menyajikan `dist/` (hasil `npm run build`) dan seluruh endpoint
  `/api/*`.
- **Mesin pengguna**: browser apa pun di jaringan yang sama →
  `http://<IP-server>:<PORT>`.
- Disarankan database satu mesin server → port PostgreSQL 5432 tidak perlu
  dibuka ke jaringan.

### 8.2 Konfigurasi `.env` khusus LAN

| Variabel | Nilai LAN |
|---|---|
| `PORT` | `3001` (default) — port yang dibuka di firewall |
| `DATABASE_URL` | `postgresql://USER:PASSWORD@localhost:5432/siarsip` (`localhost` bila DB satu mesin; bila terpisah, pakai IP mesin database) |
| `DB_SSL` | `false` (PostgreSQL LAN umumnya tanpa TLS) |
| `SESSION_SECRET` | String acak ≥32 karakter — buat sendiri, jangan dipakai ulang dari contoh |
| `COOKIE_SECURE` | `false` — akses masih HTTP (lihat §8.7) |
| `TRUST_PROXY` | `false` — koneksi langsung tanpa reverse proxy |
| `STORAGE_TYPE` | `local` |
| `STORAGE_DIR` | Path absolut di luar folder repo, mis. `C:/siarsip-data/documents` |
| `MAX_UPLOAD_MB` | `5` (default; frontend mematok angka yang sama) |
| `RBAC_TEST_ROUTES` | Jangan diisi / biarkan `false` |

Nilai lain (`SESSION_MAX_AGE_SECONDS`, `LOGIN_RATE_LIMIT_*`, `BCRYPT_ROUNDS`,
`DB_POOL_MAX`) memakai default aman di `server/src/config/env.ts`.

### 8.3 Langkah di mesin server

```powershell
git clone <url-repo> siarsip
cd siarsip
npm ci
Copy-Item .env.example .env   # lalu isi nilai nyata — JANGAN commit .env
npm run db:migrate            # sekali (migrasi 001-006, idempotent)
npm run user:create-admin     # buat akun admin awal; jangan log password
npm run build                 # hasil ke folder dist/
npm run server                # Express :3001 (API + dist/)
```

`npm run dev` (Vite :3000) dan `npm run dev:server` (watch) hanya untuk
pengembangan — untuk pemakaian kantor jalankan `npm run build` + `npm run server`.

### 8.4 Port, IP, dan firewall

- Firewall mesin server: izinkan **inbound TCP `PORT`** (default 3001) hanya
  dari segmen jaringan kantor (mis. subnet `192.168.x.0/24`) — jangan dari
  jaringan publik.
- Beri mesin server **IP statis atau reservasi DHCP** agar alamat tidak
  berubah; catat alamatnya (`http://192.168.x.x:3001`) untuk disebarkan ke staf.
- Port PostgreSQL 5432 cukup `localhost`. Bila database di mesin lain, buka
  5432 **hanya** ke IP mesin server dan gunakan password database yang kuat.
- `npm run dev` memakai `--host=0.0.0.0` (Vite :3000) — hanya nyalakan saat
  mengembangkan, bukan untuk pemakaian kantor.

### 8.5 Cookie & session di LAN

- Cookie `siarsip.sid` dikirim `HttpOnly; SameSite=Lax` dengan **`Secure=false`**
  (sesuai `COOKIE_SECURE=false`) — ini disengaja selama masih HTTP.
- Sesi disimpan server-side di PostgreSQL; berlaku `SESSION_MAX_AGE_SECONDS`
  (default 8 jam); logout menghancurkan sesi di server, bukan hanya membuang
  cookie.
- **Jangan** mengaktifkan `COOKIE_SECURE=true` selama akses masih HTTP:
  browser akan menolak mengirim cookie sehingga login terlihat gagal terus-menerus.
- Bila kelak dipasang HTTPS internal, balik keduanya: `COOKIE_SECURE=true` dan
  `TRUST_PROXY=true` (lihat §8.7).

### 8.6 Penyimpanan lampiran & backup

- Seluruh lampiran tersimpan di `STORAGE_DIR` dengan nama UUID hasil server —
  tidak pernah di dalam folder repo maupun `dist/`.
- **Backup berkala wajib**: isi folder `STORAGE_DIR` **dan** dump database
  (`pg_dump`) — keduanya diperlukan untuk pemulihan lengkap (file tanpa metadata
  database tidak bisa diakses lewat aplikasi).
- Soft delete: file fisik lampiran tetap tersimpan — siapkan kuota disk yang
  memadai untuk pemakaian jangka panjang.

### 8.7 Batasan HTTP tanpa TLS (baca sebelum membagikan ke banyak pengguna)

- Di LAN HTTP, **password login dan cookie sesi berpindah dalam plaintext** di
  jaringan. Ini dapat diterima hanya pada jaringan kantor tepercaya (idealnya
  VLAN/segmen terpisah dari jaringan tamu).
- **JANGAN** mengekspos port ini ke internet publik tanpa TLS.
- Bila perlu HTTPS: pasang reverse proxy internal (nginx/caddy) dengan
  sertifikat CA kantor, lalu set `COOKIE_SECURE=true` dan `TRUST_PROXY=true`.

### 8.8 Verifikasi LAN

Dari **mesin lain** (bukan mesin server):

1. `http://<IP-server>:<PORT>/api/health` → `{"status":"ok"}`.
2. `http://<IP-server>:<PORT>/api/health/db` → `{"status":"ok","database":"connected"}`.
3. Login ketiga role; daftar surat masuk/keluar tampil.
4. Upload → pratinjau → unduh lampiran dari mesin lain.
5. Audit Log hanya tampil untuk admin (role lain tidak melihat menu & endpoint 403).

## 9. Hal yang menunggu persetujuan pemilik proyek

1. Keputusan topologi: **A** (proxy Vercel, dengan batas upload 4,5 MB),
   **B** (single-host Railway, tanpa batas), atau penundaan Vercel.
2. Nilai `MAX_UPLOAD_MB` final (5 vs 4 bila Opsi A).
3. Jadwal & persetujuan menjalankan migrasi + pembuatan admin pertama di produksi.
4. Eksekusi deploy itu sendiri (biaya layanan & URL publik).
5. Pengisian URL backend yang sebenarnya di `vercel.json` — hanya setelah
   Opsi A disetujui dan URL Railway tercatat (§5 butir 3). **Jangan mengisi
   placeholder dengan nilai selain URL Railway yang nyata.**
