import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Inbox,
  Send,
  FileCheck,
  CheckCircle2,
  AlertTriangle,
  PieChart,
} from 'lucide-react';
import { SuratItem } from '../types';
import { CountUp } from './CountUp';

interface AnalyticsViewProps {
  items: SuratItem[];
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function getMonthKey(dateStr: string): string | null {
  const m = /^(\d{4})-(\d{2})/.exec(dateStr);
  return m ? `${m[1]}-${m[2]}` : null;
}

function formatMonthLabel(yyyymm: string): string {
  const [y, m] = yyyymm.split('-');
  const idx = Number(m) - 1;
  return `${MONTH_NAMES[idx] ?? m} ${y.slice(2)}`;
}

function isOverdueDisposisi(item: SuratItem): boolean {
  if (item.jenis !== 'masuk') return false;
  if (item.statusDisposisi && item.statusDisposisi !== 'Belum Didisposisi') return false;
  const received = Date.parse(item.tanggalDiterimaAtauKirim);
  if (Number.isNaN(received)) return false;
  return (Date.now() - received) / (1000 * 60 * 60 * 24) >= 2;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ items }) => {
  const stats = useMemo(() => {
    const masuk = items.filter((i) => i.jenis === 'masuk');
    const keluar = items.filter((i) => i.jenis === 'keluar');
    const nonTte = keluar.filter((i) => i.tipeTandaTangan === 'Manual / Basah').length;
    const tte = keluar.length - nonTte;

    const dispSelesai = masuk.filter((i) => i.statusDisposisi === 'Selesai Ditindaklanjuti').length;
    const dispProses = masuk.filter(
      (i) =>
        i.statusDisposisi === 'Didisposisi ke Pimpinan' ||
        i.statusDisposisi === 'Diteruskan ke Seksi/Staf'
    ).length;
    const dispBelum = masuk.length - dispSelesai - dispProses;
    const overdue = masuk.filter(isOverdueDisposisi).length;

    const monthBuckets = new Map<string, { masuk: number; keluar: number }>();
    for (const item of items) {
      const key = getMonthKey(item.tanggalDiterimaAtauKirim || item.tanggalSurat);
      if (!key) continue;
      const cur = monthBuckets.get(key) ?? { masuk: 0, keluar: 0 };
      if (item.jenis === 'masuk') cur.masuk += 1;
      else cur.keluar += 1;
      monthBuckets.set(key, cur);
    }
    const monthlyTrend = Array.from(monthBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, counts]) => ({ month, label: formatMonthLabel(month), ...counts }));

    const kategoriMap = new Map<string, number>();
    for (const item of items) {
      kategoriMap.set(item.kategori, (kategoriMap.get(item.kategori) ?? 0) + 1);
    }
    const categories = Array.from(kategoriMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      total: items.length,
      masukCount: masuk.length,
      keluarCount: keluar.length,
      nonTte,
      tte,
      dispSelesai,
      dispProses,
      dispBelum,
      overdue,
      monthlyTrend,
      categories,
    };
  }, [items]);

  const maxMonthly = Math.max(
    1,
    ...stats.monthlyTrend.map((m) => Math.max(m.masuk, m.keluar))
  );
  const ttePct = stats.keluarCount > 0 ? Math.round((stats.tte / stats.keluarCount) * 100) : 0;
  const nonTtePct = stats.keluarCount > 0 ? 100 - ttePct : 0;
  const selesaiPct =
    stats.masukCount > 0 ? Math.round((stats.dispSelesai / stats.masukCount) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">Analitik</h1>
      </div>

      {/* KPI Ringkas Analitik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0 }}
          className="p-4 rounded-xl border shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
            <span className="font-semibold">Total Arsip Terbaca</span>
            <BarChart3 className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold" style={{ color: 'var(--text)' }}>
            <CountUp value={stats.total} />
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            {stats.masukCount} Masuk · {stats.keluarCount} Keluar
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.06 }}
          className="p-4 rounded-xl border shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
            <span className="font-semibold">Penyelesaian Disposisi</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-500">
            <CountUp value={selesaiPct} suffix="%" />
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            {stats.dispSelesai} dari {stats.masukCount} surat masuk selesai
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.12 }}
          className="p-4 rounded-xl border shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
            <span className="font-semibold">Rasio Non-TTE (Basah)</span>
            <FileCheck className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-500">
            <CountUp value={nonTtePct} suffix="%" />
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            {stats.nonTte} dari {stats.keluarCount} surat keluar manual
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.18 }}
          className="p-4 rounded-xl border shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
            <span className="font-semibold">Melewati SLA (&ge; 2 Hari)</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold" style={{ color: 'var(--text)' }}>
            <CountUp value={stats.overdue} />
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            Surat masuk belum didisposisi
          </div>
        </motion.div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Tren Bulanan */}
        <div
          className="lg:col-span-2 p-5 rounded-xl border shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                Tren Arsip Surat per Bulan
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Perbandingan volume Surat Masuk vs Surat Keluar
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-gradient-to-t from-blue-600 to-cyan-500 inline-block" />
                Surat Masuk
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-gradient-to-t from-indigo-600 to-violet-500 inline-block" />
                Surat Keluar
              </span>
            </div>
          </div>

          {stats.monthlyTrend.length === 0 ? (
            <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Belum ada data tanggal surat untuk ditampilkan pada grafik.
            </div>
          ) : (
            <div
              className="h-56 flex items-end justify-around gap-3 pt-4 border-b px-2"
              style={{ borderColor: 'var(--border)' }}
            >
              {stats.monthlyTrend.map((m, idx) => {
                const hMasuk = Math.round((m.masuk / maxMonthly) * 160);
                const hKeluar = Math.round((m.keluar / maxMonthly) * 160);
                return (
                  <div key={m.month} className="flex flex-col items-center gap-2 flex-1 max-w-[90px]">
                    <div className="flex items-end gap-2 h-44">
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-[10px] font-bold text-blue-500">
                          <CountUp value={m.masuk} durationMs={700} />
                        </span>
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: Math.max(4, hMasuk) }}
                          transition={{ duration: 0.65, delay: idx * 0.08, ease: 'easeOut' }}
                          className="w-5 sm:w-7 bg-gradient-to-t from-blue-600 to-cyan-400 rounded-t-md shadow-xs"
                          title={`Masuk: ${m.masuk}`}
                        />
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-[10px] font-bold text-indigo-400">
                          <CountUp value={m.keluar} durationMs={700} />
                        </span>
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: Math.max(4, hKeluar) }}
                          transition={{ duration: 0.65, delay: idx * 0.08 + 0.05, ease: 'easeOut' }}
                          className="w-5 sm:w-7 bg-gradient-to-t from-indigo-600 to-violet-400 rounded-t-md shadow-xs"
                          title={`Keluar: ${m.keluar}`}
                        />
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold pb-1" style={{ color: 'var(--text-muted)' }}>
                      {m.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Proporsi TTE vs Manual + Disposisi */}
        <div
          className="p-5 rounded-xl border shadow-xs space-y-5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
              <PieChart className="w-4 h-4 text-indigo-400" />
              <span>Proporsi Surat Keluar</span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Elektronik (TTE) vs Tanda Tangan Basah
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between font-medium">
              <span className="text-emerald-500">TTE (Elektronik)</span>
              <span className="font-bold" style={{ color: 'var(--text)' }}>
                <CountUp value={stats.tte} /> ({ttePct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-2)' }}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${ttePct}%` }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
              />
            </div>

            <div className="flex justify-between font-medium pt-1">
              <span className="text-amber-500">Manual / Basah (Non-TTE)</span>
              <span className="font-bold" style={{ color: 'var(--text)' }}>
                <CountUp value={stats.nonTte} /> ({nonTtePct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-2)' }}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${nonTtePct}%` }}
                transition={{ duration: 0.7, delay: 0.1, ease: 'easeOut' }}
                className="h-full bg-gradient-to-r from-amber-500 to-orange-400 rounded-full"
              />
            </div>
          </div>

          <div className="pt-4 border-t space-y-2.5 text-xs" style={{ borderColor: 'var(--border)' }}>
            <div className="font-bold" style={{ color: 'var(--text)' }}>
              Status Disposisi Surat Masuk
            </div>
            <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
              <span className="flex items-center gap-1.5">
                <Inbox className="w-3.5 h-3.5 opacity-75" /> Belum Didisposisi
              </span>
              <span className="font-mono font-bold" style={{ color: 'var(--text)' }}>
                <CountUp value={stats.dispBelum} />
              </span>
            </div>
            <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
              <span className="flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-blue-500" /> Diteruskan / Proses
              </span>
              <span className="font-mono font-bold text-blue-500">
                <CountUp value={stats.dispProses} />
              </span>
            </div>
            <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Selesai Ditindaklanjuti
              </span>
              <span className="font-mono font-bold text-emerald-500">
                <CountUp value={stats.dispSelesai} />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Distribusi Kategori */}
      <div
        className="p-5 rounded-xl border shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <h2 className="text-sm font-bold mb-3" style={{ color: 'var(--text)' }}>
          Distribusi Kategori Surat
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {stats.categories.map(([kategori, count], idx) => {
            const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
            return (
              <div
                key={kategori}
                className="p-3.5 rounded-xl border space-y-2"
                style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <div className="flex justify-between font-semibold" style={{ color: 'var(--text)' }}>
                  <span>{kategori}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    <CountUp value={count} /> ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border)' }}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.65, delay: idx * 0.06, ease: 'easeOut' }}
                    className="h-full bg-gradient-to-r from-blue-600 to-cyan-500 rounded-full"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
