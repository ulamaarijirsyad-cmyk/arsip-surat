import os from 'os';
import { Router } from 'express';
import { checkDatabase, DatabaseNotConfiguredError } from '../db';
import { config } from '../config/env';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

/**
 * Daftar URL LAN lokal untuk memudahkan staf kantor mengakses server
 * lewat WiFi internal tanpa konfigurasi domain/cloud.
 */
healthRouter.get('/network-info', (_req, res) => {
  const nets = os.networkInterfaces();
  const lanUrls: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        lanUrls.push(`http://${net.address}:${config.port}`);
      }
    }
  }
  res.json({
    port: config.port,
    lanUrls,
    mode: 'LAN / Zero-Cost',
  });
});

/**
 * Cek koneksi ke PostgreSQL dengan menjalankan `SELECT 1`.
 */
healthRouter.get('/health/db', async (_req, res) => {
  try {
    await checkDatabase();
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      res.status(503).json({
        status: 'error',
        database: 'not_configured',
        message: 'DATABASE_URL belum dikonfigurasi di server.',
      });
      return;
    }

    const code = (err as { code?: unknown })?.code;
    const name = err instanceof Error ? err.name : 'UnknownError';
    console.error(
      `[db] Health check gagal (code: ${typeof code === 'string' ? code : 'unknown'}, type: ${name})`,
    );
    res.status(503).json({
      status: 'error',
      database: 'unavailable',
      message: 'Server tidak dapat terhubung ke database. Periksa konfigurasi dan log server.',
    });
  }
});
