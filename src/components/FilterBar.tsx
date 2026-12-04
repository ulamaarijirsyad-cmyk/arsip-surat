import React from 'react';
import { Search, Filter, Calendar, X, Tag } from 'lucide-react';
import { KategoriSurat } from '../types';

interface FilterBarProps {
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  selectedKategori: string;
  setSelectedKategori: (val: string) => void;
  filterTipeTtd: string;
  setFilterTipeTtd: (val: string) => void;
  filterBulan: string;
  setFilterBulan: (val: string) => void;
  onResetFilter: () => void;
}

const KATEGORI_OPTIONS: KategoriSurat[] = [
  'Undangan',
  'Permohonan',
  'Pemberitahuan',
  'Laporan',
  'Keputusan',
  'Surat Tugas',
  'Lainnya',
];

export const FilterBar: React.FC<FilterBarProps> = ({
  searchQuery,
  setSearchQuery,
  selectedKategori,
  setSelectedKategori,
  filterTipeTtd,
  setFilterTipeTtd,
  filterBulan,
  setFilterBulan,
  onResetFilter,
}) => {
  const isFiltered = searchQuery || selectedKategori || filterTipeTtd || filterBulan;
  const quickSearches = ['Air Permukaan', 'Undangan', 'Kecamatan', 'Bhakti', 'Manual / Basah', 'Rudito'];

  return (
    <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari perihal, nomor surat, instansi, penandatangan..."
            className="w-full pl-10 pr-3 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
          />
        </div>

        <div className="md:col-span-3 relative">
          <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={selectedKategori}
            onChange={(e) => setSelectedKategori(e.target.value)}
            className="w-full pl-8 pr-3 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
          >
            <option value="">Semua Kategori</option>
            {KATEGORI_OPTIONS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={filterTipeTtd}
            onChange={(e) => setFilterTipeTtd(e.target.value)}
            className="w-full px-3 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
          >
            <option value="">Semua Format TTD</option>
            <option value="Manual / Basah">Manual / Basah</option>
            <option value="TTE (Elektronik)">TTE (Elektronik)</option>
          </select>
        </div>

        <div className="md:col-span-2 relative flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="month"
            value={filterBulan}
            onChange={(e) => setFilterBulan(e.target.value)}
            className="w-full pl-8 pr-2 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-500 mr-1">
            <Tag className="w-3 h-3" /> Cepat cari:
          </span>
          {quickSearches.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setSearchQuery(q)}
              className={`px-2.5 py-1 rounded-full border transition-all active:scale-95 ${
                searchQuery === q
                  ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                  : 'bg-slate-100/80 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border-slate-200/80'
              }`}
            >
              {q}
            </button>
          ))}
        </div>

        {isFiltered && (
          <button
            type="button"
            onClick={onResetFilter}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-2.5 py-1 rounded-lg hover:bg-rose-50 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Reset Filter
          </button>
        )}
      </div>
    </div>
  );
};
