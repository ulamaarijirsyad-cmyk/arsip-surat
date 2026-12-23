import React from 'react';
import { motion } from 'motion/react';
import {
  Inbox,
  Send,
  Calendar,
  FileText,
  Paperclip,
  ChevronRight,
  CheckCircle2,
  Clock,
  FileCheck,
  Building,
  User,
  FolderOpen,
} from 'lucide-react';
import { SuratItem } from '../types';
import { SuratMiniPreview } from './SuratMiniPreview';

interface SuratCardProps {
  item: SuratItem;
  onSelect: (item: SuratItem) => void;
  onPreviewLampiran: (item: SuratItem) => void;
}

export const SuratCard: React.FC<SuratCardProps> = ({
  item,
  onSelect,
  onPreviewLampiran,
}) => {
  const isMasuk = item.jenis === 'masuk';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="rounded-2xl border hover:border-brand overflow-hidden transition-all hover:shadow-md hover:-translate-y-0.5 group flex flex-col justify-between" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Pratinjau isi file nyata / cuplikan teks */}
      <div
        onClick={() => onSelect(item)}
        className="relative h-44 w-full border-b cursor-pointer overflow-hidden"
        style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
      >
        <SuratMiniPreview item={item} />
      </div>

      <div className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                isMasuk
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
              }`}
            >
              {isMasuk ? <Inbox className="w-3 h-3" /> : <Send className="w-3 h-3" />}
              {isMasuk ? 'SURAT MASUK' : 'SURAT KELUAR'}
            </span>

            {item.nomorAgenda && (
              <span className="font-mono text-[11px] text-slate-600 font-semibold px-2 py-0.5 bg-slate-100 rounded-md">
                {item.nomorAgenda}
              </span>
            )}

            <span className="text-[11px] font-medium text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/80">
              {item.kategori}
            </span>
          </div>

          {!isMasuk && item.tipeTandaTangan && (
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                item.tipeTandaTangan === 'Manual / Basah'
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
              }`}
            >
              <FileCheck className="w-3 h-3" />
              {item.tipeTandaTangan}
            </span>
          )}

          {isMasuk && item.statusDisposisi && (
            <span
              className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                item.statusDisposisi === 'Selesai Ditindaklanjuti'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-blue-100 text-blue-800'
              }`}
            >
              {item.statusDisposisi === 'Selesai Ditindaklanjuti' ? (
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              ) : (
                <Clock className="w-3 h-3 text-blue-600" />
              )}
              {item.statusDisposisi}
            </span>
          )}
        </div>

        <h3
          onClick={() => onSelect(item)}
          className="text-sm font-bold text-slate-900 group-hover:text-blue-700 transition-colors cursor-pointer line-clamp-2 mb-1.5"
        >
          {item.perihal}
        </h3>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mb-3">
          <div className="flex items-center gap-1 font-mono px-2 py-0.5 rounded-md text-[11px] border" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
            <FileText className="w-3 h-3 text-slate-400" />
            <span className="font-semibold">{item.nomorSurat}</span>
          </div>
          <div className="flex items-center gap-1 text-slate-500 text-[11px]">
            <Calendar className="w-3 h-3 text-slate-400" />
            <span>{item.tanggalSurat}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs p-2.5 rounded-xl border mb-3" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              {isMasuk ? 'Asal Pengirim' : 'Bagian Pembuat'}
            </span>
            <div className="flex items-center gap-1 font-medium text-slate-800 mt-0.5 truncate">
              <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{item.asalPengirim}</span>
            </div>
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              {isMasuk ? 'Tujuan Disposisi' : 'Pihak Tujuan'}
            </span>
            <div className="flex items-center gap-1 font-medium text-slate-800 mt-0.5 truncate">
              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{item.tujuanSurat || '—'}</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
          {item.ringkasanIsi || '—'}
        </p>
      </div>

      <div className="px-4 py-2.5 border-t flex items-center justify-between gap-2 text-xs" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-2">
          {item.lampiran.length > 0 ? (
            <button
              onClick={() => onPreviewLampiran(item)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 font-medium rounded-lg transition-colors text-xs"
            >
              <Paperclip className="w-3.5 h-3.5 text-blue-600" />
              <span>{item.lampiran.length} Berkas</span>
            </button>
          ) : (
            <span className="text-slate-400 text-[11px] italic">Tanpa lampiran</span>
          )}

          {item.lokasiFisikBuku && (
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-slate-400">
              <FolderOpen className="w-3 h-3" />
              <span className="truncate max-w-[110px]">{item.lokasiFisikBuku}</span>
            </span>
          )}
        </div>

        <button
          onClick={() => onSelect(item)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-white text-xs font-semibold transition-opacity hover:opacity-90" style={{ backgroundColor: 'var(--brand)' }}
        >
          <span>Detail</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.div>
  );
};
