/**
 * API Layer Disposisi (Phase 2G-1) — klien resmi endpoint backend:
 *
 *   GET  /api/surat-masuk/:id/disposisi  → { data: DisposisiApi[] }   (riwayat timeline)
 *   POST /api/surat-masuk/:id/disposisi  → { data: DisposisiApi }      (kirim dari form)
 *   GET  /api/disposisi/:id              → { data: DisposisiApi }      (detail 1 baris)
 *   PUT  /api/disposisi/:id/status       → { data: DisposisiApi }      (status tindak lanjut)
 *
 * Kontrak diverifikasi dari `server/src/routes/disposisi.ts`.
 *
 * Semua request memakai helper `src/lib/api.ts` (cookie sesi browser,
 * error dipetakan ke ApiError berpesan aman). Data disposisi HANYA
 * berasal dari backend — tidak pernah dari localStorage.
 */
import { apiFetch } from './api';
import type { DisposisiApi, DisposisiListResponse, DisposisiLog } from '../types';

/** Body POST /surat-masuk/:id/disposisi — sama persis field form UI. */
export interface DisposisiBaruBody {
  kepada: string;
  instruksi: string;
  catatan: string | null;
}

/**
 * Riwayat disposisi 1 surat masuk — dipanggil saat modal detail dibuka
 * (khusus surat dari API, jenis masuk). 404 bila surat tidak ada/terhapus.
 */
export async function fetchDaftarDisposisi(suratMasukId: string): Promise<DisposisiApi[]> {
  const res = await apiFetch<DisposisiListResponse>(
    `/surat-masuk/${encodeURIComponent(suratMasukId)}/disposisi`,
  );
  return Array.isArray(res.data) ? res.data : [];
}

/** Kirim disposisi baru (admin — keputusan role tetap di backend). */
export async function buatDisposisi(
  suratMasukId: string,
  body: DisposisiBaruBody,
): Promise<DisposisiApi> {
  const res = await apiFetch<{ data?: DisposisiApi }>(
    `/surat-masuk/${encodeURIComponent(suratMasukId)}/disposisi`,
    { method: 'POST', body },
  );
  if (!res.data) throw new Error('Respons server tidak berisi data disposisi.');
  return res.data;
}

/**
 * Peta model API → model tampilan `DisposisiLog` (timeline modal).
 * - `dari`   = nama lengkap pengirim dari server (bukan teks hardcode).
 * - `kepada` = teks bebas bila ada, kalau tidak nama akun penerima.
 * - `tanggal` = created_at dipotong 'YYYY-MM-DD HH:mm' (UTC — konsisten
 *   dengan perilaku lokal lama yang memakai toISOString).
 * - `sudahDibaca` = status 'selesai' (satu-satunya sinyal tindak lanjut
 *   di skema; field ini tidak dirender di UI saat ini).
 */
export function mapDisposisiApiToLog(d: DisposisiApi): DisposisiLog {
  return {
    id: String(d.id),
    dari: d.from_full_name,
    kepada: d.kepada_teks ?? d.to_full_name ?? '(tanpa tujuan)',
    instruksi: d.instruksi,
    catatan: d.catatan ?? undefined,
    tanggal: d.created_at.replace('T', ' ').slice(0, 16),
    sudahDibaca: d.status === 'selesai'
  };
}
