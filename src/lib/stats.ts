/**
 * Helper API statistik dashboard (Phase 2H-7) — konsumen
 * GET /api/stats/summary (admin & pimpinan; backend tetap otoritas).
 *
 * Dashboard dirender HANYA untuk pimpinan di sisi klien; menyembunyikan
 * menu BUKAN keamanan — requireRole('admin', 'pimpinan') di backend
 * menolak anonim (401) dan petugas (403).
 */
import { apiFetch } from './api';
import type { RingkasanStatsResponse } from '../types';

/**
 * Ambil ringkasan agregat. Melempar ApiError berpesan aman dari apiFetch
 * (401 sesi berakhir, 403 akses ditolak, 503 database belum dikonfigurasi).
 */
export function fetchRingkasanStats(): Promise<RingkasanStatsResponse> {
  return apiFetch<RingkasanStatsResponse>('/stats/summary');
}
