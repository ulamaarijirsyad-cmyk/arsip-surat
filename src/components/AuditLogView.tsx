/**
 * Halaman Audit Log (Phase 2H-5) — tampilan riwayat aktivitas sistem.
 *
 * Sumber data: GET /api/audit-logs (Phase 2H-4, ADMIN SAJA) dengan
 * pagination & filter dari SERVER — TIDAK ada mock data dan TIDAK ada
 * pagination di browser. Membaca log TIDAK PERNAH menulis audit baru
 * (dijamin backend).
 *
 * Menu ini hanya dirender untuk admin, tetapi menyembunyikan menu BUKAN
 * pengamanan: bila API menjawab 403 (mis. role berubah di sesi berjalan),
 * panel menampilkan pesan akses ditolak yang aman; 401 → onSessionExpired
 * (perilaku sesi kedaluwarsa sama dengan daftar surat).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle,
  FolderSearch,
  History,
  Loader2,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import { AuditLogItem, AuditLogListResponse, AuditOutcome } from '../types';
import { ApiError, type ApiErrorKind } from '../lib/api';
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_OUTCOME_LABELS,
  AUDIT_PAGE_SIZE,
  EMPTY_AUDIT_FILTERS,
  fetchAuditLogs,
  isEmptyAuditFilters,
  type AuditLogFilters,
} from '../lib/audit';

interface AuditLogViewProps {
  /** Dipanggil saat API menjawab 401 (sesi berakhir) — sama seperti daftar surat. */
  onSessionExpired: () => void;
}

/** Badge hasil: ikon + TEKS, bukan warna saja (aksesibilitas). */
function OutcomeBadge({ outcome }: { outcome: AuditOutcome }) {
  const style: Record<AuditOutcome, { cls: string; Icon: typeof CheckCircle }> = {
    success: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: CheckCircle },
    failure: { cls: 'bg-rose-50 text-rose-700 border-rose-200', Icon: XCircle },
    denied: { cls: 'bg-amber-50 text-amber-800 border-amber-300', Icon: Ban },
  };
  const { cls, Icon } = style[outcome];
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${cls}`}>
      <Icon className="w-3 h-3" aria-hidden="true" />
      {AUDIT_OUTCOME_LABELS[outcome]}
    </span>
  );
}

/** Waktu lokal (id-ID) dari ISO timestamp; aman bila tanggal tak terbaca. */
function formatWaktu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Tabel riwayat (komponen murni, tanpa state/fetch) — diekspor agar suite
 * uji 2H-5 dapat me-render-nya statis (renderToStaticMarkup) tanpa browser.
 */
export const AuditLogTable: React.FC<{ rows: AuditLogItem[] }> = ({ rows }) => (
  <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wide">
            <th className="px-4 py-2.5 text-left font-semibold">Waktu</th>
            <th className="px-4 py-2.5 text-left font-semibold">Pengguna</th>
            <th className="px-4 py-2.5 text-left font-semibold">Peran</th>
            <th className="px-4 py-2.5 text-left font-semibold">Aktivitas</th>
            <th className="px-4 py-2.5 text-left font-semibold">Entitas</th>
            <th className="px-4 py-2.5 text-left font-semibold">Hasil</th>
            <th className="px-4 py-2.5 text-left font-semibold">Alamat IP</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.id} className="hover:bg-slate-50/60 transition-colors align-top">
              <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{formatWaktu(row.created_at)}</td>
              <td className="px-4 py-2.5 font-medium text-slate-800">{row.actor_username ?? '—'}</td>
              <td className="px-4 py-2.5 text-slate-600">{row.actor_role ?? '—'}</td>
              <td className="px-4 py-2.5">
                <span className="font-mono text-[11px] text-slate-800">{row.action}</span>
                {row.description && (
                  <span className="block text-[11px] text-slate-500 mt-0.5 max-w-xs truncate" title={row.description}>
                    {row.description}
                  </span>
                )}
              </td>
              <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{entitasLabel(row)}</td>
              <td className="px-4 py-2.5"><OutcomeBadge outcome={row.outcome} /></td>
              <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">{row.ip_address ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

/** "surat_masuk #42" atau "—" bila entitas tidak relevan (mis. login). */
function entitasLabel(row: AuditLogItem): string {
  if (!row.entity_type) return '—';
  return row.entity_id !== null ? `${row.entity_type} #${row.entity_id}` : row.entity_type;
}

/** Pesan gagal memuat — hanya pesan aman (ApiError) atau generik. */
function pesanGagal(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.kind === 'notFound') {
      return 'Layanan audit log tidak tersedia di server. Pastikan backend dijalankan dengan versi terbaru.';
    }
    return err.message;
  }
  return 'Gagal memuat riwayat aktivitas.';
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
      return 'Akun Anda tidak memiliki izin untuk membaca daftar ini.';
    case 'badRequest':
      return 'Periksa kriteria filter (mis. rentang tanggal) lalu muat ulang.';
    default:
      return 'Coba lagi; bila berulang, hubungi admin sistem.';
  }
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ onSessionExpired }) => {
  // Filter DRAFF (form) vs TERPAPAN (dikirim ke server). Request hanya
  // terjadi saat "Terapkan Filter" ditekan → tidak ada request per karakter.
  const [draft, setDraft] = useState<AuditLogFilters>(EMPTY_AUDIT_FILTERS);
  const [applied, setApplied] = useState<AuditLogFilters>(EMPTY_AUDIT_FILTERS);
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<AuditLogItem[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: AUDIT_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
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
        const res = await fetchAuditLogs(applied, page);
        if (seq !== requestSeqRef.current) return; // respons basi → abaikan
        setRows(res.data);
        setPagination(res.pagination);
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
  }, [applied, page, refreshTick]);

  // Terapkan filter → kembali ke halaman 1. Filter identik → tanpa request.
  const handleApply = () => {
    if (JSON.stringify(draft) === JSON.stringify(applied)) return;
    setApplied({ ...draft });
    setPage(1);
  };

  // Reset → bersihkan form & filter terpapan (halaman 1). Bila memang sudah
  // kosong, tanpa request ulang.
  const handleReset = () => {
    setDraft(EMPTY_AUDIT_FILTERS);
    if (isEmptyAuditFilters(applied) && page === 1 && status === 'ready') return;
    setApplied(EMPTY_AUDIT_FILTERS);
    setPage(1);
  };

  const isFiltered = !isEmptyAuditFilters(applied);
  const isLoading = status === 'loading';

  return (
    <div className="space-y-5">
      {/* Judul & deskripsi */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <History className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">Audit Log Sistem</h2>
          <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
            Riwayat aktivitas pengguna pada SI-ARSIP: siapa melakukan apa, kapan, dan hasilnya.
            Pembacaan log ini tidak tercatat sebagai aktivitas baru.
          </p>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label htmlFor="select-audit-action" className="block text-[11px] font-medium text-slate-500 mb-1">
              Aksi
            </label>
            <select
              id="select-audit-action"
              value={draft.action}
              onChange={(e) => setDraft((d) => ({ ...d, action: e.target.value }))}
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
            >
              <option value="">Semua Aksi</option>
              {AUDIT_ACTION_OPTIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="select-audit-outcome" className="block text-[11px] font-medium text-slate-500 mb-1">
              Hasil
            </label>
            <select
              id="select-audit-outcome"
              value={draft.outcome}
              onChange={(e) => setDraft((d) => ({ ...d, outcome: e.target.value }))}
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
            >
              <option value="">Semua Hasil</option>
              <option value="success">Berhasil (success)</option>
              <option value="failure">Gagal (failure)</option>
              <option value="denied">Ditolak (denied)</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="input-audit-actor" className="block text-[11px] font-medium text-slate-500 mb-1">
              Username Pelaku
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-3.5 h-3.5" />
              </div>
              <input
                id="input-audit-actor"
                type="text"
                value={draft.actor}
                onChange={(e) => setDraft((d) => ({ ...d, actor: e.target.value }))}
                onKeyDown={(e) => { if (e.key === 'Enter') handleApply(); }}
                placeholder="Cth: admin"
                maxLength={50}
                className="w-full pl-8 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="input-audit-dari" className="block text-[11px] font-medium text-slate-500 mb-1">
              Dari Tanggal
            </label>
            <input
              id="input-audit-dari"
              type="date"
              value={draft.dari}
              onChange={(e) => setDraft((d) => ({ ...d, dari: e.target.value }))}
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="input-audit-sampai" className="block text-[11px] font-medium text-slate-500 mb-1">
              Sampai Tanggal
            </label>
            <input
              id="input-audit-sampai"
              type="date"
              value={draft.sampai}
              onChange={(e) => setDraft((d) => ({ ...d, sampai: e.target.value }))}
              className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
          <button
            id="btn-audit-reset"
            onClick={handleReset}
            disabled={isLoading && isEmptyAuditFilters(draft)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-300 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filter
          </button>
          <button
            id="btn-audit-apply"
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-xs"
          >
            <History className="w-3.5 h-3.5" />
            Terapkan Filter
          </button>
        </div>
      </div>

      {/* Ringkasan hasil */}
      <div className="flex items-center justify-between text-xs text-slate-500 px-1">
        <span>
          {status === 'ready' ? (
            <>Menampilkan <strong>{rows.length}</strong> dari <strong>{pagination.total}</strong> catatan aktivitas</>
          ) : (
            <>Memuat riwayat aktivitas{isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin inline ml-1.5 text-blue-600" />}</>
          )}
        </span>
        {isFiltered && <span>Filter aktif diterapkan dari server</span>}
      </div>

      {/* Tabel / panel status */}
      {status === 'error' ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">{error}</h3>
          <p className="text-xs text-slate-500">{hintGagal(errorKind)}</p>
          <button
            onClick={() => setRefreshTick((t) => t + 1)}
            className="px-4 py-2 bg-blue-50 text-blue-600 font-semibold text-xs rounded-lg hover:bg-blue-100 transition-colors"
          >
            Coba lagi
          </button>
        </div>
      ) : isLoading && rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Memuat riwayat aktivitas...</p>
          <p className="text-xs text-slate-400">Mohon tunggu sebentar.</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <FolderSearch className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">
            {isFiltered
              ? 'Tidak ada aktivitas yang sesuai dengan filter'
              : 'Belum ada aktivitas tercatat'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isFiltered
              ? 'Coba longgarkan kriteria filter, mis. rentang tanggal atau jenis aksi.'
              : 'Setiap aktivitas pengguna pada sistem akan tercatat otomatis di halaman ini.'}
          </p>
          {isFiltered && (
            <button
              onClick={handleReset}
              className="px-4 py-2 bg-blue-50 text-blue-600 font-semibold text-xs rounded-lg hover:bg-blue-100 transition-colors"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <AuditLogTable rows={rows} />
      )}

      {/* Pagination server-side */}
      {status !== 'error' && pagination.total > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs">
          <span className="text-slate-500">
            Halaman <strong className="text-slate-800">{pagination.page}</strong> dari{' '}
            <strong>{pagination.totalPages}</strong> — total <strong>{pagination.total}</strong> catatan
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={isLoading || pagination.page <= 1}
              className="px-3 py-1.5 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Sebelumnya
            </button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={isLoading || pagination.page >= pagination.totalPages}
              className="px-3 py-1.5 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Selanjutnya
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
