-- ============================================================
-- SI-ARSIP — Phase 2G-1: kompatibilitas tabel disposisi dengan UI
--
-- Bukti audit (WAJIB sebelum menambah migrasi ini):
-- * Tabel `disposisi` sudah ada sejak 001, tetapi bermodel
--   user→user (to_user_id NOT NULL, FK ke users).
-- * Form UI "Teruskan Disposisi" (ModalDetailSurat) memakai TUJUAN
--   TEKS BEBAS (mis. "Sanjaya / Tim Teknis") dan catatan opsional —
--   tidak ada kolom untuk keduanya di skema lama.
-- * DB saat audit: 0 baris disposisi → aman mengubah constraint.
-- * Komentar 001: "vocabulary nilai final menyusul" → ditetapkan
--   di phase ini: 'menunggu' (default lama) | 'selesai'.
--
-- Idempotent (aman diulang): DROP NOT NULL = no-op bila sudah
-- nullable; ADD COLUMN IF NOT EXISTS; ADD CONSTRAINT lewat DO block.
-- TIDAK menghapus/menambah data apa pun.
-- ============================================================

-- 1) Tujuan boleh berupa teks bebas (bukan akun terdaftar).
--    Baris baru API mengisi kepada_teks dan membiarkan to_user_id NULL;
--    bila kelak ada pemilih user, to_user_id dapat diisi sekaligus.
ALTER TABLE disposisi ALTER COLUMN to_user_id DROP NOT NULL;

-- 2) Kolom teks tujuan & catatan sesuai field form UI yang sudah ada.
ALTER TABLE disposisi ADD COLUMN IF NOT EXISTS kepada_teks varchar(150);
ALTER TABLE disposisi ADD COLUMN IF NOT EXISTS catatan text;

-- 3) Vocabulary status tindak lanjut (baris): menunggu | selesai.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conname = 'ck_disposisi_status'
           AND conrelid = 'disposisi'::regclass
    ) THEN
        ALTER TABLE disposisi
            ADD CONSTRAINT ck_disposisi_status
            CHECK (status IN ('menunggu', 'selesai'));
    END IF;
END $$;

COMMENT ON COLUMN disposisi.to_user_id IS
    'Penerima akun terdaftar. NULL = tujuan berupa teks bebas (lihat kepada_teks).';
COMMENT ON COLUMN disposisi.kepada_teks IS
    'Tujuan disposisi teks bebas dari form UI (mis. "Tim Teknis").';
COMMENT ON COLUMN disposisi.catatan IS
    'Catatan tambahan dari form UI (opsional).';
COMMENT ON COLUMN disposisi.status IS
    'Status tindak lanjut baris: menunggu | selesai (vocabulary ditetapkan Phase 2G-1).';
COMMENT ON COLUMN disposisi.completed_at IS
    'Terisi saat status = selesai; NULL saat status = menunggu.';
