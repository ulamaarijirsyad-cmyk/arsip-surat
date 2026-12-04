import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ClipboardList,
  Inbox,
  Loader2,
  RefreshCw,
  Send,
} from 'lucide-react';
import type { RingkasanStats } from '../types';
import { ApiError, type ApiErrorKind } from '../lib/api';
import { fetchRingkasanStats } from '../lib/stats';

/**
 * Dashboard khusus Pemimpin (Phase 2H-7) — ringkasan pengawasan surat
 * & disposisi dari GET /api/stats/summary.
 *
 * Akses:
 * - Komponen ini HANYA dirender App.tsx untuk role pimpinan (guard klien).
 *   Menyembunyikan menu BUKAN keamanan — backend requireRole('admin',
 *   'pimpinan') menolak anonim (401) & petugas (403) di setiap request.
 * - Tidak ada aksi tulis di sini: Pemimpin memantau angka, lalu menelusuri
 *   daftar (onNavigate) untuk detail surat, timeline disposisi, dan
 *   lampiran memakai modal/izin baca yang SUDAH ada — tanpa menduplikasi
 *   fitur daftar.
 *
 * State mengikuti pola AuditLogView: status loading/ready/error, guard
 * race requestSeqRef, ApiError berpesan aman, sesi berakhir → onSessionExpired.
 */

interface DashboardPimpinanProps {
  /** Navigasi ke daftar surat (tab aktif) — kembali ke tampilan 'surat'. */
  onNavigate: (tab: 'masuk' | 'keluar') => void;
  onSessionExpired: () => void;
}

/** Pesan gagal memuat — hanya pesan aman (ApiError) atau generik. */
function pesanGagal(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.kind === 'notFound') {
      return 'Layanan statistik tidak tersedia di server. Pastikan backend dijalankan dengan versi terbaru.';
    }
    return err.message;
  }
  return 'Gagal memuat ringkasan.';
}

function hintGagal(kind: ApiErrorKind | null): string {
  switch (kind) {
    case 'network':
      return 'Periksa koneksi ke server kantor lalu coba lagi.';
    case 'server':
      return 'Server sedang mengalami gangguan. Coba lagi beberapa saat.';
    case 'notFound':
      return 'Endpoint tidak ditemukan di backend — jalankan backend dengan versi kode terbaru.';
    case 'forbidden':
      return 'Akun Anda tidak memiliki izin membaca ringkasan ini.';
    default:
      return 'Coba lagi; bila berulang, hubungi admin sistem.';
  }
}

/** Kartu angka ringkas. */
const StatCard: React.FC<{
  label: string;
  value: number;
  icon: React.ReactNode;
  iconClass: string;
  title: string;
}> = ({ label, value, icon, iconClass, title }) => (
  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs" title={title}>
    <div className="flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${iconClass}`}>
        {icon}
      </div>
      <div>
        <span className="text-[11px] font-medium text-slate-500 block">{label}</span>
        <span className="text-xl font-bold text-slate-900">{value}</span>
      </div>
    </div>
  </div>
);

export const DashboardPimpinan: React.FC<DashboardPimpinanProps> = ({
  onNavigate,
  onSessionExpired,
}) => {
  const [data, setData] = useState<RingkasanStats | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [errorKind, setErrorKind] = useState<ApiErrorKind | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const seq = ++requestSeqRef.current;
    setStatus('loading');

    (async () => {
      try {
        const res = await fetchRingkasanStats();
        if (seq !== requestSeqRef.current) return; // respons basi → abaikan
        setData(res.data);
        setError('');
        setErrorKind(null);
        setStatus('ready');
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          onSessionExpired();
          return;
        }
        setError(pesanGagal(err));
        setErrorKind(err instanceof ApiError ? err.kind : 'server');
        setStatus('error');
      }
    })();
  }, [refreshTick, onSessionExpired]);

  const kosong = data !== null && data.surat_masuk === 0 && data.surat_keluar === 0;

  return (
    <div className="space-y-5">
      {/* Judul + segarkan */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Dashboard Pemimpin</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ringkasan pengawasan surat masuk, surat keluar, dan tindak lanjut disposisi.
          </p>
        </div>
        <button
          id="btn-refresh-stats"
          onClick={() => setRefreshTick((t) => t + 1)}
          disabled={status === 'loading'}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${status === 'loading' ? 'animate-spin' : ''}`} />
          <span>Segarkan</span>
        </button>
      </div>

      {status === 'loading' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-8 flex items-center justify-center text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin mr-2 text-blue-600" />
          Memuat ringkasan...
        </div>
      )}

      {status === 'error' && (
        <div className="bg-white rounded-xl border border-red-200 shadow-xs p-6">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4.5 h-4.5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-red-700">Ringkasan gagal dimuat</p>
              <p className="text-xs text-slate-600 mt-1">{error}</p>
              <p className="text-xs text-slate-500 mt-0.5">{hintGagal(errorKind)}</p>
              <button
                onClick={() => setRefreshTick((t) => t + 1)}
                className="mt-3 px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
              >
                Coba lagi
              </button>
            </div>
          </div>
        </div>
      )}

      {status === 'ready' && data !== null && (
        <>
          {/* Kartu angka utama — arti angka mengikuti skema (baris aktif). */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <StatCard
              label="Surat Masuk"
              value={data.surat_masuk}
              icon={<Inbox className="w-5 h-5" />}
              iconClass="bg-blue-50 text-blue-600"
              title="Surat masuk aktif (belum dihapus) di sistem"
            />
            <StatCard
              label="Surat Keluar"
              value={data.surat_keluar}
              icon={<Send className="w-5 h-5" />}
              iconClass="bg-indigo-50 text-indigo-600"
              title="Surat keluar aktif (belum dihapus) di sistem"
            />
            <StatCard
              label="Disposisi Menunggu"
              value={data.disposisi_menunggu}
              icon={<ClipboardList className="w-5 h-5" />}
              iconClass="bg-amber-50 text-amber-600"
              title="Disposisi berstatus menunggu tindak lanjut (induk surat masih aktif)"
            />
          </div>

          {/* Rincian status TTE surat keluar — vocabulary skema:
              manual | elektronik | belum. */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4">
            <h3 className="text-sm font-bold text-slate-900">Status TTE Surat Keluar</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Rincian tanda tangan pada surat keluar aktif: manual/basah, TTE elektronik, atau
              belum.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                <span className="text-[11px] font-medium text-amber-800 block">
                  Manual / Basah (Non-TTE)
                </span>
                <span className="text-lg font-bold text-amber-950">{data.status_tte.manual}</span>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <span className="text-[11px] font-medium text-emerald-800 block">
                  TTE Elektronik
                </span>
                <span className="text-lg font-bold text-emerald-950">
                  {data.status_tte.elektronik}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="text-[11px] font-medium text-slate-600 block">Belum TTE</span>
                <span className="text-lg font-bold text-slate-900">{data.status_tte.belum}</span>
              </div>
            </div>
          </div>

          {kosong && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900">
              Belum ada surat tercatat di sistem. Angka akan muncul setelah staf/admin menginput
              surat masuk dan surat keluar.
            </div>
          )}

          {/* Navigasi ke daftar — detail surat, timeline disposisi, dan lampiran
              diakses lewat modal daftar yang sudah ada (sesuai izin baca). */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4">
            <h3 className="text-sm font-bold text-slate-900">Telusuri Data</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Buka daftar untuk melihat detail surat, timeline disposisi, dan lampiran sesuai
              izin Anda.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                id="btn-ke-surat-masuk"
                onClick={() => onNavigate('masuk')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>Lihat Surat Masuk</span>
              </button>
              <button
                id="btn-ke-surat-keluar"
                onClick={() => onNavigate('keluar')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Lihat Surat Keluar</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
