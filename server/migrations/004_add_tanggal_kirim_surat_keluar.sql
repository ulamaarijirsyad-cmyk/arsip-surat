-- Phase 2F-1: kolom tanggal pengiriman surat keluar.
--
-- Alasan teknis penambahan (migrasi BARU, tidak mengubah 001-003):
-- * Form & UI Surat Keluar mengisi "Tanggal Surat Dikirim" sebagai field
--   WAJIB, tetapi tabel surat_keluar (migration 001) belum memiliki
--   kolomnya. Tanpa kolom ini, tanggal kirim akan hilang saat integrasi
--   API (kehilangan data bisnis nyata).
-- * Padanan pada surat_masuk adalah kolom tanggal_diterima (NOT NULL).
-- * Sifat ADD COLUMN IF NOT EXISTS → idempotent; nullable agar aman untuk
--   baris lama (baca aplikasi memakai tanggal_surat bila NULL); tidak
--   menyentuh data pengguna lain dan tidak mereset database.
ALTER TABLE surat_keluar ADD COLUMN IF NOT EXISTS tanggal_kirim date;

COMMENT ON COLUMN surat_keluar.tanggal_kirim IS
    'Tanggal surat keluar dikirim. Nullable untuk baris lama; baca aplikasi memakai tanggal_surat bila NULL.';
