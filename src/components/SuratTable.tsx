import React from 'react';
import {
  Inbox,
  Send,
  Paperclip,
  Printer,
  Eye,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
} from 'lucide-react';
import { SuratItem } from '../types';
import { printLembarDisposisi } from '../lib/printDisposisi';

interface SuratTableProps {
  items: SuratItem[];
  onSelect: (item: SuratItem) => void;
  onPreviewLampiran: (item: SuratItem) => void;
}

function isOverdueDisposisi(item: SuratItem): boolean {
  if (item.jenis !== 'masuk') return false;
  if (item.statusDisposisi && item.statusDisposisi !== 'Belum Didisposisi') return false;
  const received = Date.parse(item.tanggalDiterimaAtauKirim);
  if (Number.isNaN(received)) return false;
  const diffDays = (Date.now() - received) / (1000 * 60 * 60 * 24);
  return diffDays >= 2;
}

export const SuratTable: React.FC<SuratTableProps> = ({
  items,
  onSelect,
  onPreviewLampiran,
}) => {
  return (
    <div className="bg-white/95 backdrop-blur-xs rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-gradient-to-r from-[#0b1936] to-[#0f2347] text-slate-200 uppercase text-[11px] tracking-wider">
              <th className="py-3.5 px-4 font-semibold">Jenis &amp; Agenda</th>
              <th className="py-3.5 px-4 font-semibold">Nomor &amp; Perihal Surat</th>
              <th className="py-3.5 px-4 font-semibold">Tanggal</th>
              <th className="py-3.5 px-4 font-semibold">Asal / Tujuan</th>
              <th className="py-3.5 px-4 font-semibold">Status / TTE</th>
              <th className="py-3.5 px-4 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => {
              const isMasuk = item.jenis === 'masuk';
              const overdue = isOverdueDisposisi(item);

              return (
                <tr
                  key={`${item.jenis}-${item.id}`}
                  className="hover:bg-gradient-to-r hover:from-blue-50/70 hover:to-cyan-50/40 transition-colors group"
                >
                  <td className="py-3.5 px-4 align-top whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        isMasuk
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      }`}
                    >
                      {isMasuk ? <Inbox className="w-3 h-3" /> : <Send className="w-3 h-3" />}
                      {isMasuk ? 'Masuk' : 'Keluar'}
                    </span>
                    <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                      {item.nomorAgenda || `ID-${item.id}`}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 align-top max-w-xs">
                    <button
                      onClick={() => onSelect(item)}
                      className="font-bold text-slate-900 group-hover:text-blue-700 text-left line-clamp-2 transition-colors"
                    >
                      {item.perihal}
                    </button>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                        {item.nomorSurat}
                      </span>
                      <span className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded-md">
                        {item.kategori}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 px-4 align-top whitespace-nowrap text-slate-600">
                    <div>
                      <span className="text-slate-400">Surat:</span> {item.tanggalSurat}
                    </div>
                    <div className="mt-0.5">
                      <span className="text-slate-400">
                        {isMasuk ? 'Terima:' : 'Kirim:'}
                      </span>{' '}
                      {item.tanggalDiterimaAtauKirim}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 align-top max-w-[200px]">
                    <div className="font-medium text-slate-800 truncate" title={item.asalPengirim}>
                      {item.asalPengirim}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {item.tujuanSurat ? `→ ${item.tujuanSurat}` : '—'}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 align-top whitespace-nowrap">
                    {isMasuk ? (
                      <div className="space-y-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                            item.statusDisposisi === 'Selesai Ditindaklanjuti'
                              ? 'bg-emerald-100 text-emerald-800'
                              : overdue
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {item.statusDisposisi === 'Selesai Ditindaklanjuti' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : overdue ? (
                            <AlertTriangle className="w-3 h-3 text-amber-700" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {item.statusDisposisi || 'Belum Didisposisi'}
                        </span>
                        {overdue && (
                          <div className="text-[10px] text-amber-700 font-semibold">
                            Lewat &ge; 2 hari (perlu tindak lanjut)
                          </div>
                        )}
                      </div>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          item.tipeTandaTangan === 'Manual / Basah'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        }`}
                      >
                        <FileCheck className="w-3 h-3" />
                        {item.tipeTandaTangan || 'TTE (Elektronik)'}
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-4 align-top whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {item.lampiran.length > 0 && (
                        <button
                          onClick={() => onPreviewLampiran(item)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-700 transition-colors"
                          title="Pratinjau lampiran"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => printLembarDisposisi(item)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 transition-colors"
                        title="Cetak Lembar Disposisi + QR"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onSelect(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-600 text-white font-semibold transition-colors shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Detail</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
