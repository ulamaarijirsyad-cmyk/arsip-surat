-- ============================================================
-- SI-ARSIP — Phase 2H-1: peningkatan tabel `audit_logs`
-- Database: siarsip (PostgreSQL 18)
--
-- Jalankan lewat: npm run db:migrate
-- File dijalankan SEKALI per file (dicatat di schema_migrations),
-- tetap dibuat idempotent agar aman diulang.
--
-- Bukti audit (skema `audit_logs` diperiksa LANGSUNG ke database
-- SEBELUM file ini ditulis):
-- * Tabel sudah ada sejak migration 001 dan sudah terpasang:
--   id, user_id, action, entity_type, entity_id, description,
--   ip_address, user_agent, created_at — 0 baris (belum pernah ditulis).
-- * fk_audit_logs_user saat ini ON DELETE RESTRICT: penghapusan keras
--   baris `users` (dilakukan cleanup 5 skrip test: suratMasuk,
--   suratKeluar, documents, disposisi, rbac) akan GAGAL (FK 23503)
--   begitu ada baris audit yang menunjuk user tersebut.
-- * Index yang sudah ada: pkey, (created_at), (entity_type, entity_id),
--   (user_id). BELUM ada index untuk pencarian per `action` maupun
--   per pelaku (actor_username).
-- * Tabel masih 0 baris → setiap ALTER di bawah TIDAK menyentuh
--   data apa pun (hanya menambah definisi skema).
--
-- Perubahan (semua ADDITIVE & idempotent — tidak menghapus/mengubah
-- baris mana pun, tidak mengubah tipe kolom lama, tidak mengubah data
-- bisnis):
-- 1) FK user_id: RESTRICT -> SET NULL.
--    Alasan: jejak audit harus tetap ada walau akun dihapus; identitas
--    pelaku TIDAK hilang karena disimpan sebagai snapshot di
--    actor_username / actor_role (diisi oleh kode Phase 2H-2).
-- 2) Kolom snapshot & payload: actor_username, actor_role, outcome,
--    details. outcome memakai NOT NULL DEFAULT 'success' → aman untuk
--    kode lama (ada DEFAULT, sehingga tidak ada baris yang jadi NULL
--    maupun invalid; kode lama yang tidak menulis kolom ini tetap valid).
-- 3) Index pencarian audit: per aksi dan per pelaku (+ rentang waktu).
-- 4) CHECK vocabulary outcome: success | failure | denied.
--    Ditambahkan SEBELUM ada baris (risiko nol) dan mengikuti gaya
--    migration 005 (ck_disposisi_status). Bila vocabulary berkembang,
--    tambah migrasi baru — jangan longgarkan constraint secara diam-diam.
--
-- SCOPE tahap ini HANYA migrasi + kompatibilitas tes.
-- Pencatatan aktivitas, API, dan UI audit log dikerjakan tahap lanjutan.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Kolom snapshot identitas pelaku + payload audit
--    (ADD COLUMN IF NOT EXISTS → idempotent)
-- ------------------------------------------------------------
ALTER TABLE audit_logs
    ADD COLUMN IF NOT EXISTS actor_username varchar(50);

ALTER TABLE audit_logs
    ADD COLUMN IF NOT EXISTS actor_role varchar(50);

-- outcome: 'success' (default) | 'failure' | 'denied'
-- NOT NULL + DEFAULT → selalu terisi walau ditulis oleh kode lama.
ALTER TABLE audit_logs
    ADD COLUMN IF NOT EXISTS outcome varchar(20) NOT NULL DEFAULT 'success';

-- Perubahan nilai (old/new) per aksi, format JSON.
-- TIDAK PERNAH diisi berisi password, password_hash, session id/cookie.
ALTER TABLE audit_logs
    ADD COLUMN IF NOT EXISTS details jsonb;

COMMENT ON COLUMN audit_logs.actor_username IS
    'Snapshot username pelaku saat aksi terjadi. Tetap terbaca walau user_id menjadi NULL (user dihapus).';
COMMENT ON COLUMN audit_logs.actor_role IS
    'Snapshot nama role pelaku saat aksi terjadi (admin | petugas | pimpinan).';
COMMENT ON COLUMN audit_logs.outcome IS
    'Hasil aksi: success (default) | failure | denied.';
COMMENT ON COLUMN audit_logs.details IS
    'Detail teknis aksi dalam JSON (mis. old/new value). TIDAK PERNAH memuat password, password_hash, session id, maupun cookie.';

-- ------------------------------------------------------------
-- 2. FK user_id: ON DELETE RESTRICT → ON DELETE SET NULL
--    Idempotent: hanya DROP bila constraint masih RESTRICT/dengan
--    nama sama, hanya ADD bila constraint belum ada.
-- ------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
          FROM pg_constraint
         WHERE conname = 'fk_audit_logs_user'
           AND conrelid = 'audit_logs'::regclass
           AND contype = 'f'
           AND confdeltype <> 'n'   -- 'n' = SET NULL (sudah sesuai)
    ) THEN
        ALTER TABLE audit_logs DROP CONSTRAINT fk_audit_logs_user;
    END IF;

    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint
         WHERE conname = 'fk_audit_logs_user'
           AND conrelid = 'audit_logs'::regclass
           AND contype = 'f'
    ) THEN
        ALTER TABLE audit_logs
            ADD CONSTRAINT fk_audit_logs_user
            FOREIGN KEY (user_id)
            REFERENCES users (id)
            ON UPDATE CASCADE
            ON DELETE SET NULL;
    END IF;
END $$;

COMMENT ON COLUMN audit_logs.user_id IS
    'Pelaku aksi. NULL = aksi sistem / user sudah dihapus (identitas lihat actor_username). ON DELETE SET NULL agar jejak audit tidak terhapus mengikuti akun.';

-- ------------------------------------------------------------
-- 3. CHECK vocabulary outcome (tabel masih 0 baris → aman)
-- ------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint
         WHERE conname = 'ck_audit_logs_outcome'
           AND conrelid = 'audit_logs'::regclass
    ) THEN
        ALTER TABLE audit_logs
            ADD CONSTRAINT ck_audit_logs_outcome
            CHECK (outcome IN ('success', 'failure', 'denied'));
    END IF;
END $$;

-- ------------------------------------------------------------
-- 4. Index pencarian audit
--    (action + rentang waktu) dan (pelaku + rentang waktu).
--    Index lama (created_at / entity / user_id) tetap dipakai.
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created
    ON audit_logs (action, created_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
    ON audit_logs (actor_username, created_at);
