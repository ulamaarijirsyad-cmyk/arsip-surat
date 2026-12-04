export type JenisSurat = 'masuk' | 'keluar';

export type KategoriSurat = 
  | 'Undangan'
  | 'Permohonan'
  | 'Pemberitahuan'
  | 'Laporan'
  | 'Keputusan'
  | 'Surat Tugas'
  | 'Lainnya';

export type StatusDisposisi = 
  | 'Belum Didisposisi'
  | 'Didisposisi ke Pimpinan'
  | 'Diteruskan ke Seksi/Staf'
  | 'Selesai Ditindaklanjuti';

export type TipeTandaTangan = 'Manual / Basah' | 'TTE (Elektronik)';

export interface LampiranDokumen {
  id: string;
  namaFile: string;
  ukuran: string;
  tipe: 'pdf' | 'gambar';
  url: string;
  tanggalUpload: string;
  /**
   * HANYA untuk unggahan berikutnya (Phase 2E-3): berkas asli yang menunggu
   * ID surat masuk dari server. Tidak pernah disimpan ke localStorage /
   * base64 dan tidak pernah dikirim sebagai metadata — hanya dibaca App
   * saat upload setelah surat berhasil dibuat.
   */
  file?: File;
}

export interface DisposisiLog {
  id: string;
  dari: string;
  kepada: string;
  instruksi: string;
  tanggal: string;
  catatan?: string;
  sudahDibaca: boolean;
}

export interface SuratItem {
  id: string;
  jenis: JenisSurat;
  nomorSurat: string;
  nomorAgenda: string; // Nomor urut buku agenda internal
  tanggalSurat: string; // YYYY-MM-DD
  tanggalDiterimaAtauKirim: string; // YYYY-MM-DD
  asalPengirim: string; // Jika masuk: dari siapa; Jika keluar: instansi/bagian pembuat
  tujuanSurat: string; // Jika masuk: tujuan (cth: Kepala Kantor / Seksi A); Jika keluar: penerima luar
  perihal: string;
  ringkasanIsi: string;
  kategori: KategoriSurat;
  tipeTandaTangan?: TipeTandaTangan; // Khusus surat keluar (manual vs TTE)
  penandatangan?: string; // cth: Pak Rudito
  statusDisposisi?: StatusDisposisi;
  disposisi?: DisposisiLog[];
  lampiran: LampiranDokumen[];
  sumberAsal?: 'SRIKANDI (Disalin)' | 'Fisik Langsung' | 'Email/WA Internal' | 'Manual Bagian';
  lokasiFisikBuku?: string; // cth: "Ordner 2026 / Rak B-02"
  sifatSurat?: string; // Khusus surat masuk dari API (Biasa/Penting/Segera)
  apiSource?: boolean; // true bila baris berasal dari API (bukan localStorage)
}

// ---------------------------------------------------------------------------
// Model API backend (Phase 2D-1: /api/surat-masuk) — SANGGAAN DATA SURAT MASUK.
// Hanya field bisnis; TIDAK PERNAH memuat password / session / token.
// ---------------------------------------------------------------------------

export interface SuratMasuk {
  id: number;
  nomor_surat: string;
  tanggal_surat: string; // YYYY-MM-DD
  tanggal_diterima: string; // YYYY-MM-DD
  asal_instansi: string;
  perihal: string;
  jenis_surat: string;
  sifat_surat: string;
  penandatangan: string | null;
  keterangan: string | null;
  /**
   * Status disposisi TURUNAN dari tabel disposisi (Phase 2G-1) — bukan kolom
   * tersimpan. Server menghitung: 0 baris → 'Belum Didisposisi';
   * semua baris selesai → 'Selesai Ditindaklanjuti'; selain itu →
   * 'Diteruskan ke Seksi/Staf'.
   */
  status_disposisi: StatusDisposisi;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface SuratMasukPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SuratMasukListResponse {
  data: SuratMasuk[];
  pagination: SuratMasukPagination;
}

// ---------------------------------------------------------------------------
// Model API backend (Phase 2F-1: /api/surat-keluar) — SANGGAAN DATA SURAT KELUAR.
// ---------------------------------------------------------------------------

export interface SuratKeluar {
  id: number;
  nomor_surat: string;
  tanggal_surat: string; // YYYY-MM-DD
  tanggal_kirim: string; // YYYY-MM-DD (COALESCE(tanggal_kirim, tanggal_surat) di server)
  tujuan_instansi: string;
  perihal: string;
  jenis_surat: string;
  sifat_surat: string;
  penandatangan: string | null;
  /** Token skema: 'manual' | 'elektronik' | 'belum' (placeholder phase TTE). */
  status_tte: string;
  keterangan: string | null;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface SuratKeluarListResponse {
  data: SuratKeluar[];
  pagination: SuratMasukPagination;
}

// ---------------------------------------------------------------------------
// Model API backend (Phase 2G-1: /api/surat-masuk/:id/disposisi dsb.)
// — SANGGAAN DATA DISPOSISI. Hanya field bisnis; tidak pernah memuat
// password / session. Nama pengguna diselesaikan lewat JOIN di server.
// ---------------------------------------------------------------------------

export interface DisposisiApi {
  id: number;
  surat_masuk_id: number;
  from_user_id: number;
  /** Nama lengkap pengirim (users.full_name) — untuk label "dari". */
  from_full_name: string;
  /** Penerima akun terdaftar; NULL bila tujuan hanya teks bebas. */
  to_user_id: number | null;
  to_full_name: string | null;
  /** Tujuan teks bebas dari form UI (mis. "Sanjaya / Tim Teknis"). */
  kepada_teks: string | null;
  instruksi: string;
  catatan: string | null;
  /** 'menunggu' | 'selesai' (vocabulary migrasi 005). */
  status: 'menunggu' | 'selesai';
  created_at: string;
  completed_at: string | null;
}

export interface DisposisiListResponse {
  data: DisposisiApi[];
}

/** User yang sedang login (dari GET /api/auth/me) — role dibaca dari server. */
export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  role: string; // 'admin' | 'pimpinan' ('petugas' = legacy, read-only)
}

// ---------------------------------------------------------------------------
// Model API backend (Phase 2H-4: GET /api/audit-logs) — SANGGAAN DATA AUDIT.
// 13 kolom tabel audit_logs; hanya metadata jejak audit — TIDAK PERNAH
// memuat password, hash, cookie, session, token, maupun isi dokumen.
// ---------------------------------------------------------------------------

/** Vocabulary CHECK ck_audit_logs_outcome (migrasi 006). */
export type AuditOutcome = 'success' | 'failure' | 'denied';

export interface AuditLogItem {
  id: number;
  user_id: number | null;
  action: string; // vocabulary AuditAction: 'login' | 'surat_masuk.create' | ...
  entity_type: string | null;
  entity_id: number | null;
  description: string | null;
  /** Alamat IP polos (host()) tanpa suffix /32|/128; null bila tidak diketahui. */
  ip_address: string | null;
  user_agent: string | null;
  created_at: string; // ISO timestamp
  actor_username: string | null; // null bila pelaku terhapus/tidak dikenal
  actor_role: string | null;
  outcome: AuditOutcome;
  details: unknown | null;
}

export interface AuditLogPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AuditLogListResponse {
  data: AuditLogItem[];
  pagination: AuditLogPagination;
}

/**
 * Ringkasan statistik dashboard Pemimpin (Phase 2H-7).
 * Konsumen GET /api/stats/summary (admin & pimpinan).
 *
 * Angka mengikuti skema database:
 * - surat_* = baris aktif (deleted_at IS NULL).
 * - status_tte: token API 'manual' | 'elektronik' | 'belum'.
 * - disposisi_menunggu: status 'menunggu' dengan induk surat_masuk aktif.
 */
export interface RingkasanStats {
  surat_masuk: number;
  surat_keluar: number;
  status_tte: {
    manual: number;
    elektronik: number;
    belum: number;
  };
  disposisi_menunggu: number;
}

export interface RingkasanStatsResponse {
  data: RingkasanStats;
}
