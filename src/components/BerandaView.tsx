import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Inbox,
  Loader2,
  Plus,
  Printer,
  QrCode,
  Send,
  Calendar,
  LayoutGrid,
  ShieldAlert,
  Tag,
  Users,
  Wifi,
} from 'lucide-react';
import type { AuthUser, JenisSurat, SuratItem } from '../types';
import { CountUp } from './CountUp';

/**
 * Beranda — halaman sambutan SI-ARSIP.
 *
 * Murni presentasi: seluruh angka dihitung di klien dari daftar surat yang
 * SUDAH dimuat App (tidak ada endpoint baru, tidak ada akses tulis), sehingga
 * aman untuk semua role. Tindakan (tambah surat, cetak, ekspor) hanya
 * memanggil handler yang sudah ada di App — otorisasi tetap di backend.
 */

interface BerandaViewProps {
  user: AuthUser;
  items: SuratItem[];
  loading: boolean;
  totalMasuk: number;
  totalKeluar: number;
  totalNonTte: number;
  canWrite: boolean;
  needsMonthlyBackup: boolean;
  onOpenDetail: (item: SuratItem) => void;
  onNavigate: (tab: 'semua' | 'masuk' | 'keluar') => void;
  onTambah: (jenis: JenisSurat) => void;
  onOpenAnalytics: () => void;
  onPrintAgenda: () => void;
  onExportCsv: () => void;
  onPrintLabel: () => void;
  onOpenBackup: () => void;
  onOpenLan: () => void;
  onOpenUsers?: () => void;
  onOpenAudit?: () => void;
  onOpenDashboard?: () => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAY_MS = 24 * 60 * 60 * 1000;

function salam(hour: number): string {
  if (hour < 4) return 'Selamat malam';
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

function tglPendek(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso || '-';
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

function hariLalu(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : Math.floor((Date.now() - t) / DAY_MS);
}

function tanggalAcuan(i: SuratItem): string {
  return i.tanggalDiterimaAtauKirim || i.tanggalSurat;
}

const Card: React.FC<{ className?: string; children: React.ReactNode; delay?: number }> = ({
  className = '',
  children,
  delay = 0,
}) => (
  <motion.section
    initial={{ opacity: 0, y: 14 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.4, delay, ease: 'easeOut' }}
    className={`min-w-0 bg-white/90 backdrop-blur-sm rounded-2xl border border-slate-200/80 shadow-sm ${className}`}
  >
    {children}
  </motion.section>
);

const CardTitle: React.FC<{ icon: React.ReactNode; title: string; hint?: string; action?: React.ReactNode }> = ({
  icon,
  title,
  hint,
  action,
}) => (
  <div className="flex items-start justify-between gap-3 mb-4">
    <div className="flex items-center gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">{icon}</div>
      <div>
        <h3 className="text-sm font-bold text-slate-900 leading-tight">{title}</h3>
        {hint && <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>}
      </div>
    </div>
    {action}
  </div>
);

export const BerandaView: React.FC<BerandaViewProps> = ({
  user,
  items,
  loading,
  totalMasuk,
  totalKeluar,
  totalNonTte,
  canWrite,
  needsMonthlyBackup,
  onOpenDetail,
  onNavigate,
  onTambah,
  onOpenAnalytics,
  onPrintAgenda,
  onExportCsv,
  onPrintLabel,
  onOpenBackup,
  onOpenLan,
  onOpenUsers,
  onOpenAudit,
  onOpenDashboard,
}) => {
  const now = new Date();
  const roleLabel = user.role === 'pimpinan' ? 'Pimpinan' : user.role === 'admin' ? 'Administrator' : 'Petugas';
  const namaDepan = (user.full_name || user.username).split(' ')[0];

  const data = useMemo(() => {
    const masuk = items.filter((i) => i.jenis === 'masuk');

    // Perlu tindakan: belum didisposisi, yang paling lama menunggu di atas.
    const perluTindakan = masuk
      .filter((i) => !i.statusDisposisi || i.statusDisposisi === 'Belum Didisposisi')
      .map((i) => ({ item: i, hari: hariLalu(i.tanggalDiterimaAtauKirim) }))
      .sort((a, b) => b.hari - a.hari);

    const selesai = masuk.filter((i) => i.statusDisposisi === 'Selesai Ditindaklanjuti').length;
    const belum = perluTindakan.length;
    const proses = masuk.length - selesai - belum;

    // 6 bulan terakhir berakhir di bulan berjalan (bulan kosong tetap tampil).
    const buckets: { key: string; label: string; masuk: number; keluar: number }[] = [];
    for (let k = 5; k >= 0; k--) {
      const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.push({ key, label: MONTHS[d.getMonth()], masuk: 0, keluar: 0 });
    }
    for (const i of items) {
      const b = buckets.find((x) => tanggalAcuan(i).startsWith(x.key));
      if (b) b[i.jenis] += 1;
    }

    const terbaru = [...items]
      .sort((a, b) => tanggalAcuan(b).localeCompare(tanggalAcuan(a)))
      .slice(0, 6);

    const kat = new Map<string, number>();
    for (const i of items) kat.set(i.kategori, (kat.get(i.kategori) ?? 0) + 1);
    const kategori = [...kat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

    return { masukCount: masuk.length, perluTindakan, selesai, proses, belum, buckets, terbaru, kategori };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const terlambat = data.perluTindakan.filter((p) => p.hari >= 2).length;
  const maxBar = Math.max(1, ...data.buckets.flatMap((b) => [b.masuk, b.keluar]));
  const persenSelesai = data.masukCount ? Math.round((data.selesai / data.masukCount) * 100) : 0;
  const maxKat = Math.max(1, ...data.kategori.map(([, n]) => n));

  // Donut disposisi
  const R = 52;
  const C = 2 * Math.PI * R;
  const seg = [
    { n: data.selesai, cls: 'stroke-emerald-500', label: 'Selesai', dot: 'bg-emerald-500' },
    { n: data.proses, cls: 'stroke-blue-500', label: 'Diproses', dot: 'bg-blue-500' },
    { n: data.belum, cls: 'stroke-amber-400', label: 'Belum didisposisi', dot: 'bg-amber-400' },
  ];
  let offset = 0;

  const pintasan = (canWrite
    ? [
        { icon: <Printer className="w-4 h-4" />, label: 'Cetak Buku Agenda', tone: 'text-sky-600 bg-sky-50', onClick: onPrintAgenda },
        { icon: <Download className="w-4 h-4" />, label: 'Ekspor Excel', tone: 'text-emerald-600 bg-emerald-50', onClick: onExportCsv },
        { icon: <QrCode className="w-4 h-4" />, label: 'Label / QR Ordner', tone: 'text-violet-600 bg-violet-50', onClick: onPrintLabel },
        { icon: <Archive className="w-4 h-4" />, label: 'Backup Bulanan', tone: 'text-amber-600 bg-amber-50', onClick: onOpenBackup, dot: needsMonthlyBackup },
        ...(onOpenUsers ? [{ icon: <Users className="w-4 h-4" />, label: 'Kelola Pengguna', tone: 'text-emerald-600 bg-emerald-50', onClick: onOpenUsers }] : []),
        ...(onOpenAudit ? [{ icon: <ShieldAlert className="w-4 h-4" />, label: 'Audit Log', tone: 'text-rose-600 bg-rose-50', onClick: onOpenAudit }] : []),
      ]
    : [
        { icon: <Inbox className="w-4 h-4" />, label: 'Cari Arsip Surat', tone: 'text-blue-600 bg-blue-50', onClick: () => onNavigate('semua') },
        { icon: <BarChart3 className="w-4 h-4" />, label: 'Analitik & Grafik', tone: 'text-indigo-600 bg-indigo-50', onClick: onOpenAnalytics },
        { icon: <Printer className="w-4 h-4" />, label: 'Cetak Buku Agenda', tone: 'text-sky-600 bg-sky-50', onClick: onPrintAgenda },
        { icon: <Download className="w-4 h-4" />, label: 'Ekspor Excel', tone: 'text-emerald-600 bg-emerald-50', onClick: onExportCsv },
        { icon: <Wifi className="w-4 h-4" />, label: 'Akses WiFi LAN', tone: 'text-teal-600 bg-teal-50', onClick: onOpenLan },
      ]) as { icon: React.ReactNode; label: string; tone: string; onClick: () => void; dot?: boolean }[];

  const pengingat: { text: string; tone: string; action?: { label: string; onClick: () => void } }[] = [];
  if (needsMonthlyBackup) pengingat.push({ text: 'Backup bulan ini belum dibuat.', tone: 'bg-amber-400', action: { label: 'Backup', onClick: onOpenBackup } });
  if (terlambat > 0) pengingat.push({ text: `${terlambat} surat masuk lewat 2 hari tanpa disposisi.`, tone: 'bg-rose-400' });
  if (totalNonTte > 0) pengingat.push({ text: `${totalNonTte} surat keluar masih bertanda tangan manual (non-TTE).`, tone: 'bg-sky-400' });

  return (
    <div className="space-y-5 min-w-0">
      {/* HERO */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#06142e] via-[#0b2a52] to-teal-700 text-white p-6 sm:p-8 shadow-lg shadow-blue-950/20"
      >
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className="absolute -top-24 -right-16 w-80 h-80 rounded-full bg-cyan-400/25 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 w-96 h-72 rounded-full bg-indigo-500/25 blur-3xl" />

        <div className="relative grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-7 items-center">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase text-cyan-200/90 bg-white/10 border border-white/15 rounded-full px-3 py-1">
              <Calendar className="w-3 h-3" />
              {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            {!canWrite && (
              <span className="ml-2 inline-block text-[11px] font-semibold text-white/90 bg-white/10 border border-white/15 rounded-full px-3 py-1">
                {roleLabel}
              </span>
            )}
            <h2 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight">
              {salam(now.getHours())}, {namaDepan}!
            </h2>
            <p className="mt-2 text-sm text-slate-200/90 max-w-md leading-relaxed">
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Menyiapkan ringkasan arsip…
                </span>
              ) : data.belum > 0 ? (
                <>
                  {canWrite ? 'Ada' : 'Saat ini ada'} <strong className="text-amber-300">{data.belum} surat masuk</strong> yang belum didisposisi
                  {terlambat > 0 && <>, <strong className="text-rose-300">{terlambat}</strong> di antaranya sudah lewat 2 hari</>}.
                </>
              ) : (
                'Semua surat masuk sudah memiliki disposisi.'
              )}
            </p>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {canWrite ? (
                <>
                  <button
                    type="button"
                    onClick={() => onTambah('masuk')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white hover:bg-cyan-50 rounded-xl transition-colors shadow-sm"
                  >
                    <Plus className="w-4 h-4" /> Catat Surat Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => onTambah('keluar')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/25 rounded-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" /> Surat Keluar
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('semua')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white hover:bg-cyan-50 rounded-xl transition-colors shadow-sm"
                  >
                    Buka Arsip Surat <ArrowRight className="w-4 h-4" />
                  </button>
                  {onOpenDashboard && (
                    <button
                      type="button"
                      onClick={onOpenDashboard}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/25 rounded-xl transition-colors"
                    >
                      Dashboard Pimpinan
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Surat Masuk', value: totalMasuk, icon: <Inbox className="w-4 h-4" />, tab: 'masuk' as const },
              { label: 'Surat Keluar', value: totalKeluar, icon: <Send className="w-4 h-4" />, tab: 'keluar' as const },
              { label: 'Non-TTE', value: totalNonTte, icon: <Clock className="w-4 h-4" />, tab: 'keluar' as const },
            ].map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => onNavigate(s.tab)}
                className="text-left rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur-md p-3.5 transition-colors"
              >
                <span className="text-cyan-200">{s.icon}</span>
                <div className="mt-2 text-2xl font-extrabold leading-none">
                  <CountUp value={s.value} />
                </div>
                <div className="mt-1 text-[10px] uppercase tracking-wider text-slate-300 font-semibold">{s.label}</div>
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-5 min-w-0">
        {/* PERLU TINDAKAN */}
        <Card className="p-5" delay={0.05}>
          <CardTitle
            icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
            title={canWrite ? 'Perlu Tindakan' : 'Menunggu Disposisi'}
            hint="Surat masuk yang belum didisposisi, terlama di atas"
            action={
              data.belum > 0 ? (
                <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-amber-100 text-amber-800">{data.belum} surat</span>
              ) : undefined
            }
          />
          {data.perluTindakan.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-9 text-slate-500">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-800">Tidak ada yang menunggu</p>
              <p className="text-xs mt-1">Semua surat masuk sudah punya disposisi.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.perluTindakan.slice(0, 5).map(({ item, hari }) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(item)}
                    className="w-full flex items-center gap-3 py-3 text-left group"
                  >
                    <div
                      className={`w-1.5 self-stretch rounded-full ${hari >= 2 ? 'bg-rose-400' : 'bg-amber-300'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-slate-900 truncate group-hover:text-blue-700 transition-colors">
                        {item.perihal}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {item.asalPengirim || '—'} · <span className="font-mono">{item.nomorSurat}</span>
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-bold px-2 py-1 rounded-full ${
                        hari >= 2 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {hari <= 0 ? 'Hari ini' : `${hari} hari`}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {/* TREN 6 BULAN */}
        <Card className="p-5" delay={0.15}>
          <CardTitle
            icon={<BarChart3 className="w-4 h-4 text-blue-600" />}
            title="Tren 6 Bulan Terakhir"
            hint="Jumlah surat masuk dan keluar per bulan"
            action={
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-blue-500" />Masuk</span>
                <span className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-teal-400" />Keluar</span>
              </div>
            }
          />
          <div className="flex items-end gap-2 sm:gap-4 h-40 px-1">
            {data.buckets.map((b, idx) => (
              <div key={b.key} className="flex-1 h-full flex flex-col justify-end items-center gap-2 min-w-0">
                <div className="flex items-end gap-1 w-full justify-center flex-1">
                  {(['masuk', 'keluar'] as const).map((k) => (
                    <div key={k} className="flex flex-col items-center justify-end h-full w-1/2 max-w-[22px]">
                      {b[k] > 0 && <span className="text-[10px] font-bold text-slate-600 mb-1">{b[k]}</span>}
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: b[k] === 0 ? 3 : `${(b[k] / maxBar) * 82}%` }}
                        transition={{ duration: 0.6, delay: 0.2 + idx * 0.05, ease: 'easeOut' }}
                        title={`${b.label}: ${b[k]} surat ${k}`}
                        className={`w-full rounded-t-md ${
                          b[k] === 0 ? 'bg-slate-100' : k === 'masuk' ? 'bg-gradient-to-t from-blue-600 to-blue-400' : 'bg-gradient-to-t from-teal-500 to-teal-300'
                        }`}
                      />
                    </div>
                  ))}
                </div>
                <span className={`text-[11px] font-medium ${idx === 5 ? 'text-slate-900 font-bold' : 'text-slate-500'}`}>
                  {b.label}
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenAnalytics}
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
          >
            Lihat analitik lengkap <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </Card>
        {/* AKTIVITAS TERBARU */}
        <Card className="p-5" delay={0.25}>
          <CardTitle
            icon={<Clock className="w-4 h-4 text-slate-600" />}
            title="Surat Terbaru"
            hint="Enam arsip terakhir yang tercatat"
            action={
              <button
                type="button"
                onClick={() => onNavigate('semua')}
                className="text-xs font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
              >
                Semua <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          {data.terbaru.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Belum ada surat tercatat.</p>
          ) : (
            <ol className="relative ml-3 border-l-2 border-slate-100 space-y-4">
              {data.terbaru.map((i) => (
                <li key={`${i.jenis}-${i.id}`} className="pl-5 relative">
                  <span
                    className={`absolute -left-[9px] top-1 w-4 h-4 rounded-full ring-4 ring-white flex items-center justify-center text-white ${
                      i.jenis === 'masuk' ? 'bg-blue-500' : 'bg-teal-500'
                    }`}
                  >
                    {i.jenis === 'masuk' ? <Inbox className="w-2 h-2" /> : <Send className="w-2 h-2" />}
                  </span>
                  <button type="button" onClick={() => onOpenDetail(i)} className="w-full text-left group">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[13px] font-semibold text-slate-900 truncate group-hover:text-blue-700 transition-colors">
                        {i.perihal}
                      </p>
                      <span className="text-[11px] text-slate-400 shrink-0">{tglPendek(tanggalAcuan(i))}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {i.jenis === 'masuk' ? `Dari ${i.asalPengirim || '—'}` : `Kepada ${i.tujuanSurat || '—'}`}
                      {' · '}
                      {i.kategori}
                    </p>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Card>
        </div>
        <div className="space-y-5 min-w-0">
        {/* PENGINGAT (admin) */}
        {canWrite && (
          <Card className="p-5" delay={0.05}>
            <CardTitle icon={<ShieldAlert className="w-4 h-4 text-amber-600" />} title="Pengingat" hint="Hal yang perlu diperhatikan admin" />
            {pengingat.length === 0 ? (
              <p className="text-xs text-slate-500 flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Tidak ada pengingat.</p>
            ) : (
              <ul className="space-y-2.5">
                {pengingat.map((r) => (
                  <li key={r.text} className="flex items-start gap-2.5 text-xs text-slate-700">
                    <span className={`mt-1 w-2 h-2 rounded-full shrink-0 ${r.tone}`} />
                    <span className="flex-1 leading-relaxed">{r.text}</span>
                    {r.action && (
                      <button type="button" onClick={r.action.onClick} className="shrink-0 font-semibold text-blue-700 hover:text-blue-900">
                        {r.action.label}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        {/* DONUT DISPOSISI */}
        <Card className="p-5" delay={0.1}>
          <CardTitle
            icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            title="Status Disposisi"
            hint="Seluruh surat masuk yang dimuat"
          />
          <div className="flex items-center gap-5">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90">
                <circle cx="64" cy="64" r={R} fill="none" strokeWidth="14" className="stroke-slate-100" />
                {data.masukCount > 0 &&
                  seg.map((s) => {
                    const len = (s.n / data.masukCount) * C;
                    const el = (
                      <circle
                        key={s.label}
                        cx="64"
                        cy="64"
                        r={R}
                        fill="none"
                        strokeWidth="14"
                        strokeLinecap="butt"
                        className={s.cls}
                        strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`}
                        strokeDashoffset={-offset}
                      />
                    );
                    offset += len;
                    return el;
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-extrabold text-slate-900 leading-none">{persenSelesai}%</span>
                <span className="text-[10px] text-slate-500 mt-1">selesai</span>
              </div>
            </div>
            <ul className="space-y-2 text-xs min-w-0">
              {seg.map((s) => (
                <li key={s.label} className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${s.dot}`} />
                  <span className="text-slate-600 truncate">{s.label}</span>
                  <strong className="ml-auto pl-2 text-slate-900">{s.n}</strong>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        {/* KATEGORI */}
        <Card className="p-5" delay={0.2}>
          <CardTitle icon={<Tag className="w-4 h-4 text-violet-600" />} title="Topik Terbanyak" hint="Berdasarkan kategori surat" />
          {data.kategori.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Belum ada data.</p>
          ) : (
            <ul className="space-y-3">
              {data.kategori.map(([nama, n], idx) => (
                <li key={nama}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{nama}</span>
                    <span className="font-bold text-slate-900">{n}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${(n / maxKat) * 100}%` }}
                      transition={{ duration: 0.6, delay: 0.25 + idx * 0.06 }}
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-400"
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {/* PINTASAN */}
        <Card className="p-5" delay={0.3}>
          <CardTitle icon={<LayoutGrid className="w-4 h-4 text-amber-600" />} title="Pintasan" hint="Aksi yang sering dipakai" />
          <div className="space-y-2">
            {pintasan.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={p.onClick}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors text-left"
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${p.tone}`}>{p.icon}</span>
                <span className="text-xs font-semibold text-slate-800 flex-1">{p.label}</span>
                {p.dot && <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" title="Belum backup bulan ini" />}
              </button>
            ))}
          </div>
        </Card>
        </div>
      </div>
    </div>
  );
};
