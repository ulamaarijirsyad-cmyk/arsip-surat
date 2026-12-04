import os from 'os';
import { createApp } from './app';
import { config } from './config/env';
import { StorageError, ensureStorageDir, validateStorageConfig } from './storage';

/**
 * Kumpulkan alamat IPv4 LAN aktif agar staf kantor bisa langsung membuka
 * SI-ARSIP lewat WiFi/jaringan lokal tanpa biaya cloud/domain.
 */
function getLanAddresses(port: number): string[] {
  const nets = os.networkInterfaces();
  const urls: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

/**
 * Validasi konfigurasi penyimpanan SEBELUM server mulai.
 */
try {
  const storageDir = validateStorageConfig(config.storageType, config.storageDir);
  ensureStorageDir(storageDir);
} catch (err) {
  const message = err instanceof StorageError ? err.message : 'Konfigurasi penyimpanan tidak valid.';
  console.error(`[storage] Server tidak dijalankan: ${message}`);
  console.error("[storage] Isi STORAGE_TYPE='local' dan STORAGE_DIR (path absolut) di file .env — lihat .env.example.");
  process.exit(1);
}

const app = createApp();

// Bind ke 0.0.0.0 agar dapat diakses oleh perangkat lain di WiFi/LAN kantor.
app.listen(config.port, '0.0.0.0', () => {
  console.log(`SI-ARSIP server berjalan di http://localhost:${config.port}`);
  const lanUrls = getLanAddresses(config.port);
  if (lanUrls.length > 0) {
    console.log('Akses WiFi/LAN Kantor:');
    for (const url of lanUrls) {
      console.log(`  -> ${url}`);
    }
  }
  console.log(`Health check tersedia di /api/health (port ${config.port})`);
});
