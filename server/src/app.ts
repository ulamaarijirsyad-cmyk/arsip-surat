import express from 'express';
import path from 'path';
import fs from 'fs';
import { healthRouter } from './routes/health';
import { authRouter } from './routes/auth';
import { rbacTestRouter } from './routes/rbacTest';
import { suratMasukRouter } from './routes/suratMasuk';
import { suratKeluarRouter } from './routes/suratKeluar';
import { disposisiRouter } from './routes/disposisi';
import { documentsRouter } from './routes/documents';
import { auditLogsRouter } from './routes/auditLogs';
import { statsRouter } from './routes/stats';
import { usersRouter } from './routes/users';
import { createSessionMiddleware } from './session/session';
import { errorHandler } from './middleware/errorHandler';
import { config } from './config/env';

export function createApp() {
  const app = express();

  // Jangan bocorkan framework di header respons (X-Powered-By).
  app.disable('x-powered-by');

  // Header keamanan minimal (tanpa dependensi tambahan). Route dokumen
  // menimpa dengan kebijakan sendiri (no-store, dll) bila diperlukan.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  // Di belakang proxy tepercaya (mis. Railway) set TRUST_PROXY=true:
  // Express percaya 1 hop X-Forwarded-For → req.ip = IP klien asli untuk
  // audit_logs.ip_address dan rate limit login per-IP. Default false
  // (koneksi langsung) = perilaku lama tanpa perubahan apa pun.
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(express.json({ limit: '1mb' }));

  // Session server-side (PostgreSQL store) — dipasang SEBELUM semua
  // route API agar tersedia untuk auth dan route berikutnya.
  app.use(createSessionMiddleware());

  // API routes
  app.use('/api', healthRouter);
  app.use('/api', authRouter);
  // Surat Masuk API (Phase 2D-1) — wajib login via requireAuth/requireRole.
  app.use('/api', suratMasukRouter);
  // Surat Keluar API (Phase 2F-1) — pola identik Surat Masuk.
  app.use('/api', suratKeluarRouter);
  // Disposisi API (Phase 2G-1) — riwayat/buat di balik /surat-masuk/:id/disposisi,
  // detail & status tindak lanjut di /disposisi/:id.
  app.use('/api', disposisiRouter);
  // Lampiran dokumen (Phase 2E-2) — upload/preview/download/delete.
  // Storage TIDAK pernah di-mount sebagai static directory: file hanya
  // diambil lewat endpoint ber-authenticasi ini.
  app.use('/api', documentsRouter);
  // Log audit (Phase 2H-4) — baca hanya untuk admin, tanpa penulisan audit.
  app.use('/api', auditLogsRouter);
  // Statistik ringkas (Phase 2H-7) — dashboard pengawasan: admin & pimpinan.
  app.use('/api', statsRouter);
  app.use('/api', usersRouter);

  // Endpoint test RBAC (Phase 2C-3) — hanya saat RBAC_TEST_ROUTES=true.
  // Default mati: tidak menjadi bagian fitur produksi.
  if (config.rbacTestRoutes) {
    app.use('/api', rbacTestRouter);
    console.log('[rbac] Endpoint test RBAC aktif (RBAC_TEST_ROUTES=true) — hanya untuk pengujian.');
  }

  // Serve React production build jika sudah ada (npm run build).
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    // SPA fallback: semua path non-API mengarah ke index.html
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
