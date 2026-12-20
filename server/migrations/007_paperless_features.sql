-- Migration 007: Paperless-ngx features (tags, saved_views, share_links, app_settings, task_logs)
-- Additive migration only; safe to run repeatedly (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS tags (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  color VARCHAR(16) NOT NULL DEFAULT '#17541f',
  matching_mode VARCHAR(20) NOT NULL DEFAULT 'auto',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS surat_tags (
  id SERIAL PRIMARY KEY,
  surat_jenis VARCHAR(16) NOT NULL CHECK (surat_jenis IN ('masuk', 'keluar')),
  surat_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (surat_jenis, surat_id, tag_id)
);

CREATE TABLE IF NOT EXISTS saved_views (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(100) NOT NULL,
  filter_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  default_mode VARCHAR(16) NOT NULL DEFAULT 'grid',
  show_in_sidebar BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS share_links (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  surat_jenis VARCHAR(16) NOT NULL CHECK (surat_jenis IN ('masuk', 'keluar')),
  surat_id INTEGER NOT NULL,
  access_mode VARCHAR(24) NOT NULL DEFAULT 'view',
  expires_at TIMESTAMPTZ,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key VARCHAR(80) PRIMARY KEY,
  value_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS task_logs (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  task_type VARCHAR(64) NOT NULL DEFAULT 'OCR & Indeks',
  source VARCHAR(64) NOT NULL DEFAULT 'Unggah Web',
  status VARCHAR(24) NOT NULL DEFAULT 'done' CHECK (status IN ('in_progress', 'done', 'failed')),
  message TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
