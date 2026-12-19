import React, { useEffect, useState } from 'react';
import { Search, Filter, Calendar, X, Tag, History, Paperclip } from 'lucide-react';
import { KategoriSurat } from '../types';

const RECENT_SEARCHES_KEY = 'siarsip_recent_searches_v1';

interface FilterBarProps {
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  selectedKategori: string;
  setSelectedKategori: (val: string) => void;
  filterTipeTtd: string;
  setFilterTipeTtd: (val: string) => void;
  filterBulan: string;
  setFilterBulan: (val: string) => void;
  filterTahun?: string;
  setFilterTahun?: (val: string) => void;
  filterTanggalDari?: string;
  setFilterTanggalDari?: (val: string) => void;
  filterTanggalSampai?: string;
  setFilterTanggalSampai?: (val: string) => void;
  filterLampiran?: '' | 'ada' | 'belum';
  setFilterLampiran?: (val: '' | 'ada' | 'belum') => void;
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

const TAHUN_OPTIONS = ['2026', '2025', '2024', '2023', '2022', '2021', '2020'];

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 6);
    }
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
  return [];
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchQuery,
  setSearchQuery,
  selectedKategori,
  setSelectedKategori,
  filterTipeTtd,
  setFilterTipeTtd,
  filterBulan,
  setFilterBulan,
  filterTahun = '',
  setFilterTahun,
  filterTanggalDari = '',
  setFilterTanggalDari,
  filterTanggalSampai = '',
  setFilterTanggalSampai,
  filterLampiran = '',
  setFilterLampiran,
  onResetFilter,
}) => {
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);
  const isFiltered =
    searchQuery ||
    selectedKategori ||
    filterTipeTtd ||
    filterBulan ||
    filterTahun ||
    filterTanggalDari ||
    filterTanggalSampai ||
    filterLampiran;
  const quickSearches = ['Air Permukaan', 'Undangan', 'Kecamatan', 'Bhakti', 'Manual / Basah', 'Rudito'];

  // Simpan kata kunci pencarian ke riwayat (Recents) setelah jeda mengetik
  useEffect(() => {
    const term = searchQuery.trim();
    if (term.length < 2) return;
    const timer = setTimeout(() => {
      setRecentSearches((prev) => {
        const next = [term, ...prev.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, 6);
        try {
          localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
        } catch {
          // Abaikan jika penyimpanan penuh
        }
        return next;
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleClearRecents = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // Abaikan
    }
  };

  return (
    <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari perihal, nomor surat, isi dokumen..."
            className="w-full pl-10 pr-3 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
          />
        </div>

        <div className="md:col-span-2 relative">
          <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={selectedKategori}
            onChange={(e) => setSelectedKategori(e.target.value)}
            className="w-full pl-8 pr-2 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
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

        <div className="md:col-span-2">
          <select
            value={filterTahun}
            onChange={(e) => setFilterTahun?.(e.target.value)}
            className="w-full px-3 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
          >
            <option value="">Semua Tahun</option>
            {TAHUN_OPTIONS.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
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

      {/* Baris Filter Lanjutan: Rentang Tanggal & Status Lampiran */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-0.5">
        <div className="sm:col-span-4 flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">Dari:</span>
          <input
            type="date"
            value={filterTanggalDari}
            onChange={(e) => setFilterTanggalDari?.(e.target.value)}
            className="w-full px-2.5 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
            aria-label="Filter tanggal dari"
          />
        </div>

        <div className="sm:col-span-4 flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">Sampai:</span>
          <input
            type="date"
            value={filterTanggalSampai}
            onChange={(e) => setFilterTanggalSampai?.(e.target.value)}
            className="w-full px-2.5 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all"
            aria-label="Filter tanggal sampai"
          />
        </div>

        <div className="sm:col-span-4 relative">
          <Paperclip className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={filterLampiran}
            onChange={(e) => setFilterLampiran?.(e.target.value as '' | 'ada' | 'belum')}
            className={`w-full pl-8 pr-2 py-2 border rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 transition-all ${
              filterLampiran === 'belum'
                ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold'
                : 'bg-slate-50/80 border-slate-200 text-slate-800'
            }`}
            aria-label="Filter status lampiran"
          >
            <option value="">Semua Status Lampiran</option>
            <option value="ada">Sudah Ada Lampiran</option>
            <option value="belum">Belum Ada Lampiran</option>
          </select>
        </div>
      </div>

      {/* Recents & Quick Search Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {recentSearches.length > 0 && (
            <>
              <span className="inline-flex items-center gap-1 text-blue-700 font-semibold mr-0.5">
                <History className="w-3 h-3" /> Terakhir dicari:
              </span>
              {recentSearches.map((q) => (
                <button
                  key={`recent-${q}`}
                  type="button"
                  onClick={() => setSearchQuery(q)}
                  className={`px-2.5 py-1 rounded-full border transition-all active:scale-95 ${
                    searchQuery === q
                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                      : 'bg-blue-50/80 hover:bg-blue-100 text-blue-700 border-blue-200/80'
                  }`}
                >
                  {q}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClearRecents}
                className="text-[10px] text-slate-400 hover:text-slate-600 px-1.5 py-0.5"
                title="Hapus riwayat pencarian"
              >
                Bersihkan
              </button>
              <span className="text-slate-300 mx-1">|</span>
            </>
          )}

          <span className="inline-flex items-center gap-1 text-slate-500 mr-0.5">
            <Tag className="w-3 h-3" /> Topik:
          </span>
          {quickSearches.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setSearchQuery(q)}
              className={`px-2.5 py-1 rounded-full border transition-all active:scale-95 ${
                searchQuery === q
                  ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                  : 'bg-slate-100/80 hover:bg-slate-200 text-slate-600 border-slate-200/80'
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
