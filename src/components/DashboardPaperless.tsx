import React from 'react';
import {
  Inbox,
  Clock,
  Upload,
  Eye,
  QrCode,
  Download,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import { AuthUser, SuratItem } from '../types';
import { AppLanguage, DateFormatMode, TagItem, formatTanggalId } from '../lib/paperless';
import { getUiCopy } from '../lib/i18n';
import { SuratMiniPreview } from './SuratMiniPreview';

interface DashboardPaperlessProps {
  user: AuthUser;
  items: SuratItem[];
  totalMasuk: number;
  totalKeluar: number;
  totalNonTte: number;
  dateFormat: DateFormatMode;
  language?: AppLanguage;
  tags: TagItem[];
  suratTagMap: Record<string, string[]>;
  onOpenDetail: (item: SuratItem) => void;
  onOpenUpload: () => void;
  onOpenAllDocs: () => void;
  onOpenDisposisiView: () => void;
  onExportCsv: () => void;
  onPrintAgenda: () => void;
  onPrintQr: (item: SuratItem) => void;
}

export const DashboardPaperless: React.FC<DashboardPaperlessProps> = ({
  user,
  items,
  totalMasuk,
  totalKeluar,
  totalNonTte,
  dateFormat,
  language = 'id',
  tags,
  suratTagMap,
  onOpenDetail,
  onOpenUpload,
  onOpenAllDocs,
  onOpenDisposisiView,
  onExportCsv,
  onPrintAgenda,
  onPrintQr,
}) => {
  const isAdmin = user.role === 'admin';
  const t = getUiCopy(language);
  const pending = items.filter(
    (s) => s.jenis === 'masuk' && s.statusDisposisi !== 'Selesai Ditindaklanjuti'
  );
  // Tampilkan 6 surat terbaru di bagian atas Dasbor agar ringkas & rapi
  const recent = items.slice(0, 6);
  const totalDocs = Math.max(items.length, totalMasuk + totalKeluar);
  const masukPct = totalDocs > 0 ? Math.round((totalMasuk / totalDocs) * 100) : 0;
  const keluarPct = totalDocs > 0 ? Math.round((totalKeluar / totalDocs) * 100) : 0;
  const nonTtePct = totalDocs > 0 ? Math.max(0, Math.round((totalNonTte / totalDocs) * 100)) : 0;

  const uniqueInstansi = new Set(
    items.map((s) => (s.jenis === 'masuk' ? s.asalPengirim : s.tujuanSurat)).filter(Boolean)
  ).size;

  const getItemTags = (s: SuratItem): TagItem[] => {
    const key = `${s.jenis}-${s.id}`;
    const manualIds = suratTagMap[key] || [];
    const matched = tags.filter((t) => manualIds.includes(t.id));
    if (matched.length > 0) return matched;
    const auto: TagItem[] = [];
    if (s.jenis === 'masuk' && s.statusDisposisi !== 'Selesai Ditindaklanjuti') {
      const t = tags.find((x) => x.nama === 'Disposisi');
      if (t) auto.push(t);
    }
    if (s.sifatSurat === 'Penting' || s.sifatSurat === 'Segera') {
      const t = tags.find((x) => x.nama === 'Penting');
      if (t) auto.push(t);
    }
    if (s.kategori === 'Undangan') {
      const t = tags.find((x) => x.nama === 'Undangan');
      if (t) auto.push(t);
    }
    if (s.kategori === 'Laporan') {
      const t = tags.find((x) => x.nama === 'Laporan');
      if (t) auto.push(t);
    }
    return auto;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-[28px] font-semibold tracking-tight">{t.dashboardTitle}</h1>
          <span className="text-[14.5px]" style={{ color: 'var(--text-muted)' }}>
            {t.dashboardGreeting(user.full_name || user.username)}
          </span>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportCsv}
              className="h-[38px] px-3.5 rounded-md border text-[13.5px] font-medium inline-flex items-center gap-2 transition-colors hover:bg-black/5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>{t.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={onPrintAgenda}
              className="h-[38px] px-3.5 rounded-md border text-[13.5px] font-medium inline-flex items-center gap-2 transition-colors hover:bg-black/5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              <Printer className="w-4 h-4" />
              <span>{t.printAgenda}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
        {/* Left main column */}
        <div className="space-y-5 min-w-0">
          {/* Widget 0: Tabel Ringkas Perlu Disposisi (paling atas) */}
          <div
            className="rounded-lg border shadow-xs overflow-hidden"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2 font-semibold text-[14.5px]">
                <Inbox className="w-4 h-4 text-brand" />
                <span>{t.pendingTableTitle}</span>
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded-full border"
                  style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  {pending.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenDisposisiView}
                className="text-[13px] font-semibold text-brand hover:underline"
              >
                {t.showAll}
              </button>
            </div>

            {pending.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm italic" style={{ color: 'var(--text-muted)' }}>
                {t.noPendingDisposition}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead>
                    <tr
                      className="border-b text-[12.5px] font-semibold"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-muted)', backgroundColor: 'var(--surface-2)' }}
                    >
                      <th className="py-2.5 px-4">{t.colTitle}</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">{t.colDate}</th>
                      <th className="py-2.5 px-3">{t.colTags}</th>
                      <th className="py-2.5 px-3">{t.colCorrespondent}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{t.colStatus}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                    {pending.slice(0, 5).map((s) => {
                      const itemTags = getItemTags(s);
                      return (
                        <tr
                          key={`tbl-${s.jenis}-${s.id}`}
                          onClick={() => onOpenDetail(s)}
                          className="cursor-pointer hover:bg-black/3 transition-colors"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <td className="py-2.5 px-4 min-w-[220px]">
                            <div className="font-semibold text-brand hover:underline line-clamp-1">
                              {s.perihal}
                            </div>
                            <div className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                              {s.nomorSurat}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-[12.8px]" style={{ color: 'var(--text-muted)' }}>
                            {formatTanggalId(s.tanggalDiterimaAtauKirim || s.tanggalSurat, dateFormat, language)}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap gap-1">
                              {itemTags.slice(0, 2).map((tg) => (
                                <span
                                  key={tg.id}
                                  className="px-2 py-0.5 rounded text-[11px] font-semibold text-white"
                                  style={{ backgroundColor: tg.warna }}
                                >
                                  {tg.nama}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[13px] truncate max-w-[180px]" style={{ color: 'var(--text)' }}>
                            {s.asalPengirim || '-'}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                              style={{
                                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                                borderColor: 'rgba(245, 158, 11, 0.35)',
                                color: '#b45309',
                              }}
                            >
                              {t.statusPending}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Widget 1: Baru Ditambahkan (6 kartu terbaru) */}
          <div
            className="rounded-lg border shadow-xs overflow-hidden"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2 font-semibold text-[14.5px]">
                <Clock className="w-4 h-4 text-brand" />
                <span>{t.recentlyAdded}</span>
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded-full border"
                  style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  {totalDocs}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenAllDocs}
                className="text-[13px] font-semibold text-brand hover:underline"
              >
                {t.showAll}
              </button>
            </div>

            {recent.length === 0 ? (
              <div className="p-8 text-center text-sm italic" style={{ color: 'var(--text-muted)' }}>
                {t.noDocsYet}
              </div>
            ) : (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {recent.map((s) => {
                  const itemTags = getItemTags(s);
                  return (
                    <div
                      key={`${s.jenis}-${s.id}`}
                      className="rounded-md border overflow-hidden flex flex-col transition-all hover:shadow-sm"
                      style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                    >
                      <div
                        onClick={() => onOpenDetail(s)}
                        className="relative h-48 border-b cursor-pointer overflow-hidden"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                      >
                        <SuratMiniPreview item={s} />
                        <div className="absolute top-1.5 right-1.5 flex flex-col items-end gap-1 z-10 pointer-events-none">
                          {itemTags.slice(0, 2).map((t) => (
                            <span
                              key={t.id}
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-white shadow-xs"
                              style={{ backgroundColor: t.warna }}
                            >
                              {t.nama}
                            </span>
                          ))}
                        </div>
                        <div
                          className="absolute bottom-1 right-1 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded border border-brand text-brand shadow-xs z-10 pointer-events-none"
                          style={{ backgroundColor: 'var(--surface)' }}
                        >
                          {s.jenis}
                        </div>
                      </div>

                      <div className="p-2.5 flex-1 flex flex-col">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(s)}
                          className="text-left text-[12.8px] font-semibold text-brand hover:underline line-clamp-2 leading-snug mb-1.5"
                        >
                          {(s.jenis === 'masuk' ? s.asalPengirim : s.tujuanSurat) || 'Surat'}: {s.perihal}
                        </button>
                        <div className="text-[11.5px] mt-auto mb-2 truncate" style={{ color: 'var(--text-muted)' }}>
                          {formatTanggalId(s.tanggalDiterimaAtauKirim || s.tanggalSurat, dateFormat, language)}
                        </div>
                        <div
                          className="grid grid-cols-3 border-t -mx-2.5 -mb-2.5"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <button
                            type="button"
                            disabled={!isAdmin}
                            onClick={() => isAdmin && onPrintQr(s)}
                            title={isAdmin ? t.printQrLabel : t.adminOnly}
                            className="h-8 flex items-center justify-center border-r hover:bg-black/5 disabled:opacity-30 transition-colors"
                            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(s)}
                            title={t.detailPreview}
                            className="h-8 flex items-center justify-center border-r hover:bg-black/5 transition-colors"
                            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(s)}
                            title={t.viewAttachment}
                            className="h-8 flex items-center justify-center hover:bg-black/5 transition-colors"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Widget 2: Kotak Masuk Disposisi (di bawah Baru Ditambahkan) */}
          <div
            className="rounded-lg border shadow-xs overflow-hidden"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2 font-semibold text-[14.5px]">
                <Inbox className="w-4 h-4 text-brand" />
                <span>{t.dispositionInbox}</span>
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded-full border"
                  style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  {pending.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenDisposisiView}
                className="text-[13px] font-semibold text-brand hover:underline"
              >
                {t.showAll}
              </button>
            </div>

            {pending.length === 0 ? (
              <div className="p-8 text-center text-sm italic" style={{ color: 'var(--text-muted)' }}>
                {t.noPendingDisposition}
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {pending.slice(0, 5).map((s) => {
                  const itemTags = getItemTags(s);
                  return (
                    <div
                      key={`${s.jenis}-${s.id}`}
                      onClick={() => onOpenDetail(s)}
                      className="p-4 flex gap-4 items-start cursor-pointer hover:bg-black/3 transition-colors"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <div
                        className="hidden sm:block w-[150px] h-[168px] shrink-0 rounded-md border overflow-hidden"
                        style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                      >
                        <SuratMiniPreview item={s} />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-brand hover:underline">
                            {s.asalPengirim || 'Instansi'}: {s.perihal}
                          </span>
                          {itemTags.slice(0, 3).map((t) => (
                            <span
                              key={t.id}
                              className="px-2 py-0.5 rounded text-[11px] font-semibold text-white"
                              style={{ backgroundColor: t.warna }}
                            >
                              {t.nama}
                            </span>
                          ))}
                        </div>
                        <div className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                          {s.nomorSurat} · {s.kategori} · {formatTanggalId(s.tanggalDiterimaAtauKirim || s.tanggalSurat, dateFormat, language)}
                        </div>
                        <p className="text-[13px] leading-relaxed line-clamp-3" style={{ color: 'var(--text-muted)' }}>
                          {s.ringkasanIsi || s.perihal}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right sidebar panel */}
        <div className="space-y-4">
          <button
            type="button"
            onClick={onOpenUpload}
            className="w-full rounded-lg border-2 border-dashed p-5 text-center transition-colors hover:border-brand hover:bg-brand-soft"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
          >
            <div className="flex items-center justify-center gap-2 font-semibold text-[14px]">
              <Upload className="w-4 h-4 text-brand" />
              <span>{t.uploadDocument}</span>
            </div>
            <div className="text-xs italic mt-1" style={{ color: 'var(--text-muted)' }}>
              {t.uploadBulkHint}
            </div>
          </button>

          <div
            className="rounded-lg border shadow-xs overflow-hidden"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="px-4 py-3 border-b font-semibold text-[14.5px]" style={{ borderColor: 'var(--border)' }}>
              {t.statistics}
            </div>
            <div className="px-4 py-2 text-[13.5px]">
              <div className="flex items-center justify-between py-2 border-b" style={{ borderColor: 'var(--border)' }}>
                <span>{t.pendingDisposition}</span>
                <span className="text-xs font-bold text-white px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--brand)' }}>
                  {pending.length}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b" style={{ borderColor: 'var(--border)' }}>
                <span>{t.totalDocuments}</span>
                <span className="text-xs font-bold text-white px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--brand)' }}>
                  {totalDocs}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b" style={{ borderColor: 'var(--border)' }}>
                <span>{t.outgoingNonTte}</span>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
                  {totalNonTte}
                </span>
              </div>

              <div className="my-3 h-2.5 rounded-full overflow-hidden flex border" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-2)' }}>
                <div style={{ width: `${masukPct}%`, backgroundColor: 'var(--brand)' }} />
                <div style={{ width: `${keluarPct}%`, backgroundColor: '#2563eb' }} />
                <div style={{ width: `${nonTtePct}%`, backgroundColor: '#f59e0b' }} />
              </div>

              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] mb-3" style={{ color: 'var(--text-muted)' }}>
                <span className="inline-flex items-center gap-1">
                  <i className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: 'var(--brand)' }} />
                  {t.incoming} ({masukPct}%)
                </span>
                <span className="inline-flex items-center gap-1">
                  <i className="w-2 h-2 rounded-full inline-block bg-blue-600" />
                  {t.outgoing} ({keluarPct}%)
                </span>
              </div>

              <div className="border-t pt-1" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between py-2 border-b" style={{ borderColor: 'var(--border)' }}>
                  <span>{t.navTags}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full border" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
                    {tags.length}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b" style={{ borderColor: 'var(--border)' }}>
                  <span>{t.navCorrespondents}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full border" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
                    {uniqueInstansi}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span>{t.navDocTypes}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full border" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
                    2
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
