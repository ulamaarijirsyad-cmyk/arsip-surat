import React, { useMemo, useState } from 'react';
import { X, Archive, Download, FileSpreadsheet, FileJson, CheckCircle2, AlertCircle } from 'lucide-react';
import { SuratItem } from '../types';
import { exportToCSV } from '../mockData';

export const LAST_BACKUP_MONTH_KEY = 'siarsip_last_backup_month_v1';

interface BackupBulananModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: SuratItem[];
  onBackupDone?: (periodKey: string) => void;
}

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

export const BackupBulananModal: React.FC<BackupBulananModalProps> = ({
  isOpen,
  onClose,
  items,
  onBackupDone,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey());
  const [downloadedMsg, setDownloadedMsg] = useState('');

  const lastBackup = useMemo(() => {
    try {
      return localStorage.getItem(LAST_BACKUP_MONTH_KEY) || '';
    } catch {
      return '';
    }
  }, [isOpen, downloadedMsg]);

  const filtered = useMemo(() => {
    if (!selectedMonth) return items;
    return items.filter((item) => {
      const tgl = item.tanggalDiterimaAtauKirim || item.tanggalSurat || '';
      return tgl.startsWith(selectedMonth);
    });
  }, [items, selectedMonth]);

  if (!isOpen) return null;

  const masukCount = filtered.filter((i) => i.jenis === 'masuk').length;
  const keluarCount = filtered.filter((i) => i.jenis === 'keluar').length;
  const sudahBackupBulanIni = lastBackup === currentMonthKey();

  const labelPeriode = (() => {
    if (!selectedMonth || selectedMonth.length < 7) return 'Semua Periode';
    const [y, m] = selectedMonth.split('-');
    const idx = parseInt(m, 10) - 1;
    return `${NAMA_BULAN[idx] || m} ${y}`;
  })();

  const markBackupDone = () => {
    const key = currentMonthKey();
    try {
      localStorage.setItem(LAST_BACKUP_MONTH_KEY, key);
    } catch {
      // abaikan
    }
    onBackupDone?.(key);
  };

  const handleExportCsv = () => {
    exportToCSV(filtered, `backup_arsip_${selectedMonth || 'semua'}`);
    markBackupDone();
    setDownloadedMsg(`CSV backup ${labelPeriode} (${filtered.length} surat) berhasil diunduh.`);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      periode: selectedMonth || 'semua',
      total: filtered.length,
      masuk: masukCount,
      keluar: keluarCount,
      data: filtered,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_arsip_${selectedMonth || 'semua'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    markBackupDone();
    setDownloadedMsg(`JSON backup ${labelPeriode} (${filtered.length} surat) berhasil diunduh.`);
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <Archive className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Backup Arsip Bulanan</h3>
              <p className="text-[11px] text-slate-300">Unduh rekap surat per bulan untuk cadangan kantor</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Tutup modal backup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Status pengingat bulan ini */}
          {sudahBackupBulanIni ? (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              <span>Backup bulan ini sudah pernah diunduh. Anda tetap dapat mengunduh ulang kapan saja.</span>
            </div>
          ) : (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <span>Pengingat: belum ada backup yang diunduh pada bulan ini. Disarankan simpan salinan CSV/JSON ke komputer kantor.</span>
            </div>
          )}

          {/* Pilih Bulan */}
          <div className="space-y-1.5">
            <label htmlFor="backup-month" className="block font-semibold text-slate-700">
              Pilih Bulan Arsip
            </label>
            <div className="flex items-center gap-2">
              <input
                id="backup-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setDownloadedMsg('');
                }}
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth('');
                  setDownloadedMsg('');
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors"
              >
                Semua
              </button>
            </div>
          </div>

          {/* Ringkasan */}
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
              <span className="block text-[10px] font-semibold uppercase text-slate-400">Total</span>
              <span className="text-lg font-bold text-slate-900">{filtered.length}</span>
            </div>
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70 text-center">
              <span className="block text-[10px] font-semibold uppercase text-blue-500">Masuk</span>
              <span className="text-lg font-bold text-blue-700">{masukCount}</span>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/70 text-center">
              <span className="block text-[10px] font-semibold uppercase text-indigo-500">Keluar</span>
              <span className="text-lg font-bold text-indigo-700">{keluarCount}</span>
            </div>
          </div>

          {downloadedMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium">
              {downloadedMsg}
            </div>
          )}

          {/* Tombol Unduh */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Unduh CSV</span>
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportJson}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FileJson className="w-4 h-4" />
              <span>Unduh JSON</span>
            </button>
          </div>

          <p className="text-[10px] text-slate-400 flex items-center gap-1">
            <Download className="w-3 h-3 shrink-0" />
            Backup mencakup metadata surat yang sedang dimuat ({items.length} arsip di sesi ini).
          </p>
        </div>
      </div>
    </div>
  );
};
