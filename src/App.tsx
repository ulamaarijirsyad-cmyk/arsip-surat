/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Inbox, 
  Send, 
  FileCheck, 
  Clock, 
  Search, 
  Plus, 
  FolderSearch, 
  FileSpreadsheet, 
  BookOpen, 
  Sparkles,
  Info,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Menu,
  LayoutGrid,
  Table2,
  Printer,
  Wifi,
  Upload
} from 'lucide-react';
import {
  SuratItem,
  JenisSurat,
  DisposisiLog,
  KategoriSurat,
  SuratMasuk,
  SuratMasukListResponse,
  SuratKeluar,
  SuratKeluarListResponse,
  LampiranDokumen,
  AuthUser
} from './types';
import { apiFetch, ApiError, type ApiErrorKind } from './lib/api';
import { uploadLampiran } from './lib/documents';
import { buatDisposisi } from './lib/disposisi';
import { Sidebar, type AppViewKey } from './components/Sidebar';
import { getUiCopy } from './lib/i18n';
import { Topbar } from './components/Topbar';
import { DashboardPaperless } from './components/DashboardPaperless';
import { SuratMiniPreview } from './components/SuratMiniPreview';
import { AttributesView, type AttributeTab } from './components/AttributesView';
import { TasksView } from './components/TasksView';
import { TrashView } from './components/TrashView';
import { ShareLinksView } from './components/ShareLinksView';
import { SettingsView } from './components/SettingsView';
import {
  DEFAULT_SAVED_VIEWS,
  applySettingsToDocument,
  appendTask,
  formatTanggalId,
  loadSettings,
  loadShareLinks,
  loadSuratTagMap,
  loadTags,
  loadTasks,
  loadTrash,
  saveSettings,
  saveShareLinks,
  saveSuratTagMap,
  saveTags,
  saveTasks,
  saveTrash,
  type AppSettings,
  type SavedViewItem,
  type ShareLinkItem,
  type TagItem,
  type TaskLogItem,
  type TrashRecord,
} from './lib/paperless';
import { SuratTable } from './components/SuratTable';
import { LanInfoModal } from './components/LanInfoModal';
import { AnalyticsView } from './components/AnalyticsView';
import { UserManagementView } from './components/UserManagementView';
import { CountUp } from './components/CountUp';
import { printBukuAgenda } from './lib/printDisposisi';
import { AuditLogView } from './components/AuditLogView';
import { DashboardPimpinan } from './components/DashboardPimpinan';
import { FilterBar } from './components/FilterBar';
import { SuratCard } from './components/SuratCard';
import { ModalTambahSurat } from './components/ModalTambahSurat';
import { BatchUploadModal } from './components/BatchUploadModal';
import { ModalDetailSurat } from './components/ModalDetailSurat';
import { RancanganCapstoneModal } from './components/RancanganCapstoneModal';
import { ImagePreviewModal } from './components/ImagePreviewModal';
import { BackupBulananModal, LAST_BACKUP_MONTH_KEY } from './components/BackupBulananModal';
import { LoginForm } from './components/LoginForm';
import { LandingHome } from './components/LandingHome';
import { BerandaView } from './components/BerandaView';
import { exportToCSV } from './mockData';
import { printLabelOrdner } from './lib/printDisposisi';

/**
 * Phase 2D-2 — Integrasi Surat Masuk dengan API;
 * Phase 2F-1 — Integrasi Surat Keluar dengan API.
 *
 * Sumber data:
 * - Surat Masuk  → API /api/surat-masuk (PostgreSQL) = SUMBER KEBENARAN.
 * - Surat Keluar → API /api/surat-keluar (PostgreSQL) = SUMBER KEBENARAN.
 * - Lampiran     → API /api/surat-{masuk|keluar}/:id/documents.
 * - Auth         → GET /api/auth/me (cookie server-side, bukan localStorage).
 *
 * localStorage LAMA tidak dihapus, tidak dibaca, dan tidak ditulis lagi —
 * data prototipe (Surat Masuk maupun Keluar) dibiarkan apa adanya untuk
 * kompatibilitas mundur, tetapi TIDAK PERNAH menjadi daftar surat.
 */
const PAGE_SIZE = 20; // default limit backend (maksimum 100)

const KATEGORI_LIST: KategoriSurat[] = [
  'Undangan',
  'Permohonan',
  'Pemberitahuan',
  'Laporan',
  'Keputusan',
  'Surat Tugas',
  'Lainnya'
];

/** Mapper respons API /api/surat-masuk → model tampilan SuratItem. */
function mapSuratMasukToItem(s: SuratMasuk): SuratItem {
  const kategori: KategoriSurat = KATEGORI_LIST.includes(s.jenis_surat as KategoriSurat)
    ? (s.jenis_surat as KategoriSurat)
    : 'Lainnya';
  return {
    id: String(s.id),
    jenis: 'masuk',
    nomorSurat: s.nomor_surat,
    nomorAgenda: '', // kolom nomor agenda belum ada di API (catatan gap)
    tanggalSurat: s.tanggal_surat,
    tanggalDiterimaAtauKirim: s.tanggal_diterima,
    asalPengirim: s.asal_instansi,
    tujuanSurat: '',
    perihal: s.perihal,
    ringkasanIsi: s.keterangan ?? '',
    kategori,
    penandatangan: s.penandatangan ?? undefined,
    sifatSurat: s.sifat_surat,
    // Badge status disposisi — nilai turunan dari server (Phase 2G-1).
    statusDisposisi: s.status_disposisi,
    lampiran: [],
    apiSource: true
  };
}

/**
 * Body JSON untuk POST & PUT /api/surat-masuk — skema kedua endpoint sama
 * persis (validateSuratMasukBody: full-replace, validasi ketat).
 * id / created_by / created_at / deleted_at TIDAK PERNAH dikirim.
 * nomorAgenda/tujuan/lokasi/ttd tidak ada di schema API surat masuk.
 */
function buildSuratMasukBody(item: SuratItem): Record<string, unknown> {
  return {
    nomor_surat: item.nomorSurat,
    tanggal_surat: item.tanggalSurat,
    tanggal_diterima: item.tanggalDiterimaAtauKirim,
    asal_instansi: item.asalPengirim,
    perihal: item.perihal,
    jenis_surat: item.kategori,
    sifat_surat: item.sifatSurat || 'Biasa',
    penandatangan: item.penandatangan || null,
    keterangan: item.ringkasanIsi || null
  };
}

/** Mapper respons API /api/surat-keluar → model tampilan SuratItem. */
function mapSuratKeluarToItem(s: SuratKeluar): SuratItem {
  const kategori: KategoriSurat = KATEGORI_LIST.includes(s.jenis_surat as KategoriSurat)
    ? (s.jenis_surat as KategoriSurat)
    : 'Lainnya';
  return {
    id: String(s.id),
    jenis: 'keluar',
    nomorSurat: s.nomor_surat,
    nomorAgenda: '', // kolom nomor agenda belum ada di API (catatan gap, sama seperti surat masuk)
    tanggalSurat: s.tanggal_surat,
    tanggalDiterimaAtauKirim: s.tanggal_kirim,
    // Kolom "bagian pembuat" (asal) tidak ada di schema API surat keluar
    // (catatan gap, sama seperti kolom tujuan pada surat masuk).
    asalPengirim: '',
    tujuanSurat: s.tujuan_instansi,
    perihal: s.perihal,
    ringkasanIsi: s.keterangan ?? '',
    kategori,
    sifatSurat: s.sifat_surat,
    // Vocabulary status_tte (placeholder phase TTE): token API → label UI.
    tipeTandaTangan: s.status_tte === 'elektronik' ? 'TTE (Elektronik)' : 'Manual / Basah',
    penandatangan: s.penandatangan ?? undefined,
    lampiran: [],
    apiSource: true
  };
}

/**
 * Body JSON untuk POST & PUT /api/surat-keluar — skema kedua endpoint sama
 * persis (validateSuratKeluarBody: full-replace, validasi ketat).
 * id / created_by / created_at / deleted_at TIDAK PERNAH dikirim.
 */
function buildSuratKeluarBody(item: SuratItem): Record<string, unknown> {
  return {
    nomor_surat: item.nomorSurat,
    tanggal_surat: item.tanggalSurat,
    tanggal_kirim: item.tanggalDiterimaAtauKirim,
    tujuan_instansi: item.tujuanSurat,
    perihal: item.perihal,
    jenis_surat: item.kategori,
    sifat_surat: item.sifatSurat || 'Biasa',
    penandatangan: item.penandatangan || null,
    status_tte: item.tipeTandaTangan === 'TTE (Elektronik)' ? 'elektronik' : 'manual',
    keterangan: item.ringkasanIsi || null
  };
}

/**
 * Upload berkas hasil staging SETELAH surat memiliki ID valid (masuk
 * maupun keluar). Tanpa ID → upload tidak pernah dikirim (tidak ada
 * surat yatim). Kegagalan per-file dikumpulkan; sesi berakhir → stop.
 */
async function uploadBerkasSetelahCreate(
  suratId: number | null,
  lampiran: LampiranDokumen[],
  jenis: JenisSurat,
  onUnauthorized: () => void
): Promise<{ terkirim: number; galat: string[] }> {
  const berkas = lampiran.filter(att => att.file instanceof File);
  let terkirim = 0;
  const galat: string[] = [];
  if (suratId === null) {
    if (berkas.length > 0) galat.push('ID surat tidak diterima server.');
    return { terkirim, galat };
  }
  for (const att of berkas) {
    try {
      await uploadLampiran(suratId, att.file as File, jenis);
      terkirim += 1;
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        onUnauthorized();
        galat.push('Sesi login berakhir saat mengunggah lampiran.');
        break;
      }
      galat.push(err instanceof ApiError ? err.message : 'Gagal mengunggah file.');
    }
  }
  return { terkirim, galat };
}

/** 'YYYY-MM' → rentang tanggal diterima untuk filter backend. */
function monthToRange(yyyymm: string): { dari: string; sampai: string } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyymm);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    dari: `${yyyymm}-01`,
    sampai: `${yyyymm}-${String(lastDay).padStart(2, '0')}`
  };
}

/**
 * Pesan gagal MEMUAT DAFTAR. Catatan penting: keadaan "data kosong" BUKAN
 * kegagalan — itu status 'ready' + 0 baris, dan ditampilkan panel kosong
 * terpisah. Fungsi ini hanya untuk kegagalan request.
 *
 * 404 pada endpoint daftar berarti route tidak terdaftar di backend yang
 * sedang berjalan (mis. server lama belum di-restart setelah endpoint baru
 * ditambahkan) — BUKAN berarti suratnya tidak ada, jadi pesannya dibedakan.
 */
function pesanGagalDaftar(err: unknown, label: string): string {
  if (err instanceof ApiError) {
    if (err.kind === 'notFound') {
      return `Layanan ${label} tidak tersedia di server. Pastikan backend dijalankan dengan versi terbaru.`;
    }
    return err.message;
  }
  return `Gagal memuat ${label}.`;
}

/** Subjudul panel error — disesuaikan jenis kegagalannya (koneksi vs server vs layanan). */
function hintGagalDaftar(kind: ApiErrorKind | null): string {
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
    case 'rateLimited':
      return 'Periksa kriteria pencarian atau filter, lalu muat ulang.';
    default:
      return 'Coba lagi; bila berulang, hubungi admin sistem.';
  }
}

export default function App() {
  // -----------------------------------------------------------------------
  // Tab & Filters (dideklarasikan sebelum effect yang menggunakannya)
  // -----------------------------------------------------------------------
  const [activeTab, setActiveTab] = useState<'semua' | 'masuk' | 'keluar'>('semua');
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'detail'>('grid');
  const [isSidebarOpenMobile, setIsSidebarOpenMobile] = useState(false);
  const [isLanModalOpen, setIsLanModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<AppViewKey>('beranda');
  const [activeSavedViewId, setActiveSavedViewId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [tags, setTags] = useState<TagItem[]>(() => loadTags());
  const [suratTagMap, setSuratTagMap] = useState<Record<string, string[]>>(() => loadSuratTagMap());
  const [shareLinks, setShareLinks] = useState<ShareLinkItem[]>(() => loadShareLinks());
  const [tasks, setTasks] = useState<TaskLogItem[]>(() => loadTasks());
  const [trashItems, setTrashItems] = useState<TrashRecord[]>(() => loadTrash());
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    applySettingsToDocument(settings);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKategori, setSelectedKategori] = useState('');
  const [filterTipeTtd, setFilterTipeTtd] = useState('');
  const [filterBulan, setFilterBulan] = useState('');
  const [filterTahun, setFilterTahun] = useState('');
  const [filterTanggalDari, setFilterTanggalDari] = useState('');
  const [filterTanggalSampai, setFilterTanggalSampai] = useState('');
  const [filterLampiran, setFilterLampiran] = useState<'' | 'ada' | 'belum'>('');
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [lastBackupMonth, setLastBackupMonth] = useState(() => {
    try {
      return localStorage.getItem(LAST_BACKUP_MONTH_KEY) || '';
    } catch {
      return '';
    }
  });

  // -----------------------------------------------------------------------
  // Auth: sesi via GET /api/auth/me (cookie server-side, bukan localStorage).
  // -----------------------------------------------------------------------
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [showLogin, setShowLogin] = useState(false);

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const res = await apiFetch<{ user: AuthUser }>('/auth/me');
        if (!ignore) setUser(res.user);
      } catch {
        // 401 (belum login / sesi berakhir) atau gangguan jaringan → layar login.
        if (!ignore) setUser(null);
      } finally {
        if (!ignore) setAuthChecked(true);
      }
    })();
    return () => {
      ignore = true;
    };
  }, []);

  const handleLogin = async (username: string, password: string) => {
    const res = await apiFetch<{ user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: { username, password },
      showServerMessage: true
    });
    setUser(res.user);
    setAuthNotice('');
    setRefreshTick(t => t + 1);
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Cookie dibuang oleh server; lanjutkan logout di sisi UI.
    }
    setUser(null);
    setAuthNotice('');
    setShowLogin(false);
    setActiveView('beranda');
    setMasukItems([]);
    setPagination({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
    setMasukStatus('loading');
    setDashboardItems(null);
    setKeluarItems([]);
    setKeluarPagination({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
    setKeluarStatus('loading');
    setNonTteTotal(null);
    setSelectedDetailItem(null);
    setDetailError('');
  };

  /** Dipanggil saat API menjawab 401 di tengah sesi. */
  const handleSessionExpired = () => {
    setUser(null);
    setShowLogin(true);
    setActiveView('beranda');
    setAuthNotice('Anda belum login atau sesi telah berakhir.');
  };

  // -----------------------------------------------------------------------
  // Daftar Surat Masuk dari API (pagination + filter dari SERVER).
  // -----------------------------------------------------------------------
  const [masukItems, setMasukItems] = useState<SuratItem[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0
  });
  const [masukStatus, setMasukStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [masukError, setMasukError] = useState('');
  /** Jenis kegagalan muat daftar (membedakan pesan: koneksi/server/layanan). */
  const [masukErrorKind, setMasukErrorKind] = useState<ApiErrorKind | null>(null);
  const [page, setPage] = useState(1);
  const [debouncedQ, setDebouncedQ] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [dashboardItems, setDashboardItems] = useState<SuratItem[] | null>(null);
  const requestSeqRef = useRef(0);

  // Muat daftar penuh (hingga 100 surat masuk + 100 keluar) khusus Dasbor
  // agar widget "Baru Ditambahkan" menampilkan semua arsip yang diunggah.
  useEffect(() => {
    if (!user) return;
    let ignore = false;
    (async () => {
      try {
        const [resMasuk, resKeluar] = await Promise.all([
          apiFetch<SuratMasukListResponse>('/surat-masuk?page=1&limit=100'),
          apiFetch<SuratKeluarListResponse>('/surat-keluar?page=1&limit=100'),
        ]);
        if (ignore) return;
        const combined = [
          ...resMasuk.data.map(mapSuratMasukToItem),
          ...resKeluar.data.map(mapSuratKeluarToItem),
        ].sort((a, b) => {
          const da = a.tanggalDiterimaAtauKirim || a.tanggalSurat || '';
          const db = b.tanggalDiterimaAtauKirim || b.tanggalSurat || '';
          if (db !== da) return db.localeCompare(da);
          return Number(b.id) - Number(a.id);
        });
        setDashboardItems(combined);
      } catch {
        // Fallback ke daftar terpaginasi bila gagal
        if (!ignore) setDashboardItems(null);
      }
    })();
    return () => {
      ignore = true;
    };
  }, [user, refreshTick]);

  // Debounce pencarian (hindari request tiap karakter).
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(searchQuery.trim());
      setPage(1);
      setKeluarPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Ganti filter → kembali ke halaman pertama (kedua daftar).
  useEffect(() => {
    setPage(1);
    setKeluarPage(1);
  }, [selectedKategori, filterBulan, filterTipeTtd]);

  useEffect(() => {
    if (!user) return;

    const seq = ++requestSeqRef.current;
    setMasukStatus('loading');

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(PAGE_SIZE));
    if (debouncedQ) params.set('q', debouncedQ);
    if (selectedKategori) params.set('jenis_surat', selectedKategori);
    if (filterTanggalDari || filterTanggalSampai) {
      if (filterTanggalDari) params.set('diterima_dari', filterTanggalDari);
      if (filterTanggalSampai) params.set('diterima_sampai', filterTanggalSampai);
    } else if (filterBulan) {
      const range = monthToRange(filterBulan);
      if (range) {
        params.set('diterima_dari', range.dari);
        params.set('diterima_sampai', range.sampai);
      }
    } else if (/^\d{4}$/.test(filterTahun)) {
      params.set('diterima_dari', `${filterTahun}-01-01`);
      params.set('diterima_sampai', `${filterTahun}-12-31`);
    }

    (async () => {
      try {
        const res = await apiFetch<SuratMasukListResponse>(`/surat-masuk?${params.toString()}`);
        if (seq !== requestSeqRef.current) return; // respons basi → abaikan
        setMasukItems(res.data.map(mapSuratMasukToItem));
        setPagination(res.pagination);
        setMasukError('');
        setMasukErrorKind(null);
        setMasukStatus('ready');
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          handleSessionExpired();
          return;
        }
        setMasukError(pesanGagalDaftar(err, 'surat masuk'));
        setMasukErrorKind(err instanceof ApiError ? err.kind : 'server');
        setMasukStatus('error');
      }
    })();
  }, [user, page, debouncedQ, selectedKategori, filterBulan, filterTahun, filterTanggalDari, filterTanggalSampai, refreshTick]);

  // -----------------------------------------------------------------------
  // Daftar Surat Keluar dari API (Phase 2F-1) — pola sama seperti masuk:
  // pagination + filter dari SERVER (q, kategori, tipe TTD, rentang bulan).
  // -----------------------------------------------------------------------
  const [keluarItems, setKeluarItems] = useState<SuratItem[]>([]);
  const [keluarPagination, setKeluarPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0
  });
  const [keluarStatus, setKeluarStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [keluarError, setKeluarError] = useState('');
  /** Jenis kegagalan muat daftar (membedakan pesan: koneksi/server/layanan). */
  const [keluarErrorKind, setKeluarErrorKind] = useState<ApiErrorKind | null>(null);
  const [keluarPage, setKeluarPage] = useState(1);
  /** Total surat keluar Non-TTE (global, tanpa filter) untuk kartu statistik. */
  const [nonTteTotal, setNonTteTotal] = useState<number | null>(null);
  const keluarSeqRef = useRef(0);

  /** 'Manual / Basah' | 'TTE (Elektronik)' → token status_tte di API. */
  function tipeTtdToStatusToken(tipe: string): string | null {
    if (!tipe) return null;
    return tipe === 'TTE (Elektronik)' ? 'elektronik' : 'manual';
  }

  useEffect(() => {
    if (!user) return;

    const seq = ++keluarSeqRef.current;
    setKeluarStatus('loading');

    const params = new URLSearchParams();
    params.set('page', String(keluarPage));
    params.set('limit', String(PAGE_SIZE));
    if (debouncedQ) params.set('q', debouncedQ);
    if (selectedKategori) params.set('jenis_surat', selectedKategori);
    const statusToken = tipeTtdToStatusToken(filterTipeTtd);
    if (statusToken) params.set('status_tte', statusToken);
    if (filterTanggalDari || filterTanggalSampai) {
      if (filterTanggalDari) params.set('tanggal_dari', filterTanggalDari);
      if (filterTanggalSampai) params.set('tanggal_sampai', filterTanggalSampai);
    } else if (filterBulan) {
      const range = monthToRange(filterBulan);
      if (range) {
        params.set('tanggal_dari', range.dari);
        params.set('tanggal_sampai', range.sampai);
      }
    } else if (/^\d{4}$/.test(filterTahun)) {
      params.set('tanggal_dari', `${filterTahun}-01-01`);
      params.set('tanggal_sampai', `${filterTahun}-12-31`);
    }

    (async () => {
      try {
        // Query kedua (limit=1, tanpa filter) → total Non-TTE global untuk
        // kartu statistik; jumlah baris tidak dibaca, hanya pagination.total.
        const [res, resNonTte] = await Promise.all([
          apiFetch<SuratKeluarListResponse>(`/surat-keluar?${params.toString()}`),
          apiFetch<SuratKeluarListResponse>('/surat-keluar?limit=1&status_tte=manual')
        ]);
        if (seq !== keluarSeqRef.current) return; // respons basi → abaikan
        setKeluarItems(res.data.map(mapSuratKeluarToItem));
        setKeluarPagination(res.pagination);
        setNonTteTotal(resNonTte.pagination.total);
        setKeluarError('');
        setKeluarErrorKind(null);
        setKeluarStatus('ready');
      } catch (err) {
        if (seq !== keluarSeqRef.current) return;
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          handleSessionExpired();
          return;
        }
        setKeluarError(pesanGagalDaftar(err, 'surat keluar'));
        setKeluarErrorKind(err instanceof ApiError ? err.kind : 'server');
        setKeluarStatus('error');
      }
    })();
  }, [user, keluarPage, debouncedQ, selectedKategori, filterTipeTtd, filterBulan, filterTahun, filterTanggalDari, filterTanggalSampai, refreshTick]);

  // -----------------------------------------------------------------------
  // Detail surat (GET /api/surat-masuk/:id untuk baris dari API).
  // -----------------------------------------------------------------------
  const [selectedDetailItem, setSelectedDetailItem] = useState<SuratItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailSeqRef = useRef(0);

  const handleSelectDetail = (item: SuratItem) => {
    setSelectedDetailItem(item);
    setDetailError('');

    if (!item.apiSource) {
      // Baris non-API tidak ada lagi (semua surat dari server) — fallback aman.
      detailSeqRef.current++;
      setDetailLoading(false);
      return;
    }

    const seq = ++detailSeqRef.current;
    setDetailLoading(true);
    const endpoint = item.jenis === 'keluar' ? '/surat-keluar/' : '/surat-masuk/';
    (async () => {
      try {
        const res =
          item.jenis === 'keluar'
            ? await apiFetch<{ data: SuratKeluar }>(`${endpoint}${item.id}`)
            : await apiFetch<{ data: SuratMasuk }>(`${endpoint}${item.id}`);
        if (seq !== detailSeqRef.current) return; // modal sudah ditutup/ganti
        setSelectedDetailItem(
          item.jenis === 'keluar'
            ? mapSuratKeluarToItem(res.data as SuratKeluar)
            : mapSuratMasukToItem(res.data as SuratMasuk)
        );
        setDetailLoading(false);
      } catch (err) {
        if (seq !== detailSeqRef.current) return;
        setDetailLoading(false);
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          handleSessionExpired();
          return;
        }
        setDetailError(err instanceof ApiError ? err.message : 'Gagal memuat detail surat.');
      }
    })();
  };


  // Auto-buka detail surat ketika diakses lewat scan QR Code (?open=masuk-12 / ?open=keluar-5)
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const openParam = params.get('open');
    if (!openParam) return;
    const match = /^(masuk|keluar)-(\d+)$/.exec(openParam.trim());
    if (!match) return;
    const [, targetJenis, targetId] = match;
    const jenis = targetJenis as 'masuk' | 'keluar';

    // Bersihkan ?open= dari URL agar tidak terbuka ulang saat refresh
    params.delete('open');
    const cleanSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    setActiveView('surat');
    setActiveTab(jenis);

    const existing = (jenis === 'keluar' ? keluarItems : masukItems).find((i) => i.id === targetId);
    if (existing) {
      handleSelectDetail(existing);
      return;
    }

    const endpoint = jenis === 'keluar' ? `/surat-keluar/${targetId}` : `/surat-masuk/${targetId}`;
    setDetailLoading(true);
    setDetailError('');
    (async () => {
      try {
        const res =
          jenis === 'keluar'
            ? await apiFetch<{ data: SuratKeluar }>(endpoint)
            : await apiFetch<{ data: SuratMasuk }>(endpoint);
        const mapped =
          jenis === 'keluar'
            ? mapSuratKeluarToItem(res.data as SuratKeluar)
            : mapSuratMasukToItem(res.data as SuratMasuk);
        setSelectedDetailItem(mapped);
      } catch (err) {
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          handleSessionExpired();
        } else {
          showFlash('Arsip dari QR Code tidak ditemukan atau sudah dihapus.', true);
        }
      } finally {
        setDetailLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleCloseDetail = () => {
    detailSeqRef.current++; // buat request yang masih melayang jadi basi
    setSelectedDetailItem(null);
    setDetailError('');
    setDetailLoading(false);
  };

  const handleRetryDetail = () => {
    if (selectedDetailItem) handleSelectDetail(selectedDetailItem);
  };

  // -----------------------------------------------------------------------
  // Modals & notifikasi
  // -----------------------------------------------------------------------
  const [isTambahModalOpen, setIsTambahModalOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [batchInitialFiles, setBatchInitialFiles] = useState<File[]>([]);
  const [defaultJenisTambah, setDefaultJenisTambah] = useState<JenisSurat>('masuk');
  // Surat Masuk yang sedang DIUBAH (mode edit modal tambah) — null = mode tambah.
  const [editingItem, setEditingItem] = useState<SuratItem | null>(null);
  const [isRancanganModalOpen, setIsRancanganModalOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<{ url: string; title: string } | null>(null);
  const [flash, setFlash] = useState('');
  // true → toast memakai warna peringatan (mis. surat tersimpan tetapi
  // lampiran gagal diunggah); false → sukses (hijau) seperti biasa.
  const [flashIsError, setFlashIsError] = useState(false);

  const showFlash = (message: string, isError = false) => {
    setFlashIsError(isError);
    setFlash(message);
  };

  /**
   * Buka pratinjau lampiran. Object URL blob (dari endpoint /content)
   * DICABUT saat ditutup/diganti agar tidak bocor memori; URL eksternal
   * prototipe tidak terpengaruh (revokeObjectURL hanya berlaku untuk blob).
   */
  const openPreviewAttachment = (url: string, title: string) => {
    setPreviewAttachment(prev => {
      if (prev && prev.url.startsWith('blob:')) URL.revokeObjectURL(prev.url);
      return { url, title };
    });
  };

  const closePreviewAttachment = () => {
    setPreviewAttachment(prev => {
      if (prev && prev.url.startsWith('blob:')) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(''), 4000);
    return () => clearTimeout(timer);
  }, [flash]);

  // -----------------------------------------------------------------------
  // Handlers
  // -----------------------------------------------------------------------
  const handleOpenTambahModal = (jenis: JenisSurat) => {
    setDefaultJenisTambah(jenis);
    setIsTambahModalOpen(true);
  };

  const handleOpenBatchModal = (jenis: JenisSurat = 'masuk', files: File[] = []) => {
    setDefaultJenisTambah(jenis);
    setBatchInitialFiles(files);
    setIsBatchModalOpen(true);
  };

  const handleSaveSurat = async (newItem: SuratItem) => {
    if (newItem.jenis === 'masuk') {
      // Kirim HANYA field bisnis — created_by/id/dates server yang menentukan.
      let suratId: number | null = null;
      try {
        const res = await apiFetch<{ data?: SuratMasuk }>('/surat-masuk', {
          method: 'POST',
          body: buildSuratMasukBody(newItem)
        });
        const id = Number(res.data?.id);
        suratId = Number.isSafeInteger(id) && id > 0 ? id : null;
      } catch (err) {
        // Surat BELUM tersimpan → aman melempar error agar modal menampilkan
        // pesan dan user boleh mencoba lagi TANPA risiko surat duplikat.
        if (err instanceof ApiError && err.kind === 'unauthorized') handleSessionExpired();
        throw err;
      }

      // Upload lampiran HANYA setelah surat ada dan memiliki ID valid.
      const { terkirim, galat } = await uploadBerkasSetelahCreate(
        suratId,
        newItem.lampiran,
        'masuk',
        handleSessionExpired
      );

      // Disposisi awal dari form "Instruksi Disposisi" (Phase 2G-1): kirim
      // SETELAH surat tersimpan. Gagal TIDAK membatalkan surat & TIDAK
      // dilempar (seperti lampiran) — modal bisa tertutup tanpa risiko
      // surat duplikat; kegagalan di-flash sebagai peringatan.
      let disposisiTerkirim = false;
      let galatDisposisi = '';
      const instruksiAwal = newItem.disposisi?.[0];
      if (instruksiAwal && suratId) {
        try {
          await buatDisposisi(String(suratId), {
            kepada: instruksiAwal.kepada,
            instruksi: instruksiAwal.instruksi,
            catatan: instruksiAwal.catatan ?? null
          });
          disposisiTerkirim = true;
        } catch (err) {
          if (err instanceof ApiError && err.kind === 'unauthorized') handleSessionExpired();
          galatDisposisi = err instanceof ApiError ? err.message : 'Gagal mengirim disposisi awal.';
        }
      }

      // Kembali ke halaman 1 lalu muat ulang agar surat baru langsung terlihat.
      setPage(1);
      setRefreshTick(t => t + 1);

      const rincianGagal: string[] = [];
      if (galat.length > 0) rincianGagal.push(`${galat.length} lampiran gagal: ${galat[0]}`);
      if (galatDisposisi) rincianGagal.push(`disposisi gagal: ${galatDisposisi}`);

      if (rincianGagal.length > 0) {
        // SENGAJA tidak melempar error: surat SUDAH terbuat, dan error yang
        // membuat modal tetap terbuka bisa memicu POST kedua (surat duplikat).
        showFlash(
          `Surat tersimpan${terkirim > 0 ? ` (${terkirim} lampiran terunggah)` : ''}, ` +
            `tetapi ${rincianGagal.join('; ')}`,
          true
        );
      } else if (terkirim > 0 && disposisiTerkirim) {
        showFlash(`Surat masuk berhasil ditambahkan (${terkirim} lampiran terunggah, 1 disposisi terkirim).`);
      } else if (terkirim > 0) {
        showFlash(`Surat masuk berhasil ditambahkan (${terkirim} lampiran terunggah).`);
      } else if (disposisiTerkirim) {
        showFlash('Surat masuk berhasil ditambahkan (1 disposisi terkirim).');
      } else {
        showFlash('Surat masuk berhasil ditambahkan.');
      }
      return;
    }

    // Surat keluar (Phase 2F-1): pola sama seperti surat masuk.
    let suratId: number | null = null;
    try {
      const res = await apiFetch<{ data?: SuratKeluar }>('/surat-keluar', {
        method: 'POST',
        body: buildSuratKeluarBody(newItem)
      });
      const id = Number(res.data?.id);
      suratId = Number.isSafeInteger(id) && id > 0 ? id : null;
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') handleSessionExpired();
      throw err;
    }

    const { terkirim, galat } = await uploadBerkasSetelahCreate(
      suratId,
      newItem.lampiran,
      'keluar',
      handleSessionExpired
    );

    setKeluarPage(1);
    setRefreshTick(t => t + 1);

    if (galat.length > 0) {
      showFlash(
        `Surat tersimpan${terkirim > 0 ? ` (${terkirim} lampiran terunggah)` : ''}, ` +
          `tetapi ${galat.length} lampiran gagal: ${galat[0]}`,
        true
      );
    } else if (terkirim > 0) {
      showFlash(`Surat keluar berhasil ditambahkan (${terkirim} lampiran terunggah).`);
    } else {
      showFlash('Surat keluar berhasil ditambahkan.');
    }
  };

  /**
   * Kirim disposisi dari form modal detail (Phase 2G-1).
   *
   * Surat dari API → POST /api/surat-masuk/:id/disposisi (server adalah
   * sumber kebenaran). Error DILEMPAR agar modal menampilkan pesan ramah;
   * modal memuat ulang timeline-nya sendiri setelah sukses.
   * Baris non-API (tidak ada lagi — semua surat masuk dari API) tetap
   * memakai perilaku lokal lama di bawah.
   */
  const handleAddDisposisi = async (suratId: string, disposisi: DisposisiLog) => {
    const target = masukItems.find(i => i.id === suratId);

    if (!target || target.apiSource) {
      try {
        await buatDisposisi(suratId, {
          kepada: disposisi.kepada,
          instruksi: disposisi.instruksi,
          catatan: disposisi.catatan ?? null
        });
      } catch (err) {
        if (err instanceof ApiError && err.kind === 'unauthorized') handleSessionExpired();
        throw err;
      }
      // Badge kartu: baris baru berstatus 'menunggu' → rantai belum selesai.
      setMasukItems(prev =>
        prev.map(i => (i.id === suratId ? { ...i, statusDisposisi: 'Diteruskan ke Seksi/Staf' as const } : i))
      );
      setSelectedDetailItem(prev =>
        prev && prev.id === suratId
          ? { ...prev, statusDisposisi: 'Diteruskan ke Seksi/Staf' as const }
          : prev
      );
      return;
    }

    // Cabang lokal (tidak tercapai saat ini — semua surat masuk dari API);
    // dipertahankan agar perilaku tetap sama bila ada baris non-API.
    const updated = masukItems.map(item => {
      if (item.id === suratId) {
        const currentDisp = item.disposisi || [];
        return {
          ...item,
          statusDisposisi: 'Diteruskan ke Seksi/Staf' as const,
          disposisi: [...currentDisp, disposisi]
        };
      }
      return item;
    });
    setMasukItems(updated);
    if (selectedDetailItem && selectedDetailItem.id === suratId) {
      const currentDisp = selectedDetailItem.disposisi || [];
      setSelectedDetailItem({
        ...selectedDetailItem,
        statusDisposisi: 'Diteruskan ke Seksi/Staf',
        disposisi: [...currentDisp, disposisi]
      });
    }
  };

  // -----------------------------------------------------------------------
  // Ubah & Hapus Surat (PUT/DELETE /api/surat-masuk/:id & /api/surat-keluar/:id).
  // Kedua endpoint sudah tersedia & teruji; RBAC: admin (2H-6).
  // -----------------------------------------------------------------------

  /** Buka form Ubah dengan nilai tersimpan — hanya surat dari API (kedua jenis). */
  const handleOpenEditSurat = (item: SuratItem) => {
    if (!item.apiSource) return;
    setEditingItem(item);
  };

  /**
   * Simpan perubahan via PUT (full-replace — TIDAK membuat surat baru).
   * Endpoint mengikuti jenis surat (masuk ↔ keluar).
   * Sukses → perbarui detail yang terbuka di belakang + segarkan daftar.
   * Gagal → error DILEMPAR agar modal edit menampilkan pesan ramah
   * (400/403/404); tidak ada baris yang berubah di server.
   */
  const handleUbahSurat = async (edited: SuratItem) => {
    try {
      if (edited.jenis === 'keluar') {
        const res = await apiFetch<{ data?: SuratKeluar }>(`/surat-keluar/${edited.id}`, {
          method: 'PUT',
          body: buildSuratKeluarBody(edited)
        });
        if (res.data && selectedDetailItem && selectedDetailItem.id === edited.id) {
          setSelectedDetailItem(mapSuratKeluarToItem(res.data));
        }
        setRefreshTick(t => t + 1);
        showFlash('Perubahan surat keluar berhasil disimpan.');
      } else {
        const res = await apiFetch<{ data?: SuratMasuk }>(`/surat-masuk/${edited.id}`, {
          method: 'PUT',
          body: buildSuratMasukBody(edited)
        });
        if (res.data && selectedDetailItem && selectedDetailItem.id === edited.id) {
          setSelectedDetailItem(mapSuratMasukToItem(res.data));
        }
        setRefreshTick(t => t + 1);
        showFlash('Perubahan surat masuk berhasil disimpan.');
      }
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') handleSessionExpired();
      throw err;
    }
  };

  /**
   * Hapus surat (soft delete di server: baris tetap ada, deleted_at
   * terisi). Endpoint mengikuti jenis surat.
   * Sukses → tutup modal detail, segarkan daftar, toast.
   * Gagal → error DILEMPAR agar modal detail menampilkan pesannya.
   */
  const handleHapusSurat = async (item: SuratItem) => {
    const endpoint = item.jenis === 'keluar' ? `/surat-keluar/${item.id}` : `/surat-masuk/${item.id}`;
    try {
      await apiFetch(endpoint, { method: 'DELETE' });
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') handleSessionExpired();
      throw err;
    }
    const trashEntry: TrashRecord = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      suratId: item.id,
      jenis: item.jenis,
      nomorSurat: item.nomorSurat,
      perihal: item.perihal,
      instansi: (item.jenis === 'masuk' ? item.asalPengirim : item.tujuanSurat) || '-',
      deletedAt: new Date().toISOString(),
    };
    const nextTrash = [trashEntry, ...trashItems].slice(0, 200);
    setTrashItems(nextTrash);
    saveTrash(nextTrash);

    handleCloseDetail();
    setRefreshTick(t => t + 1);
    showFlash(
      item.jenis === 'keluar'
        ? 'Surat keluar dipindahkan ke Sampah.'
        : 'Surat masuk dipindahkan ke Sampah.'
    );
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedKategori('');
    setFilterTipeTtd('');
    setFilterBulan('');
    setFilterTahun('');
    setFilterTanggalDari('');
    setFilterTanggalSampai('');
    setFilterLampiran('');
  };

  // -----------------------------------------------------------------------
  // Filter & turunan tampilan
  // (filter server-side sudah diterapkan pada effect masing-masing daftar)
  // -----------------------------------------------------------------------

  const visibleItems = useMemo(() => {
    const base =
      activeTab === 'masuk'
        ? masukItems
        : activeTab === 'keluar'
          ? keluarItems
          : [...masukItems, ...keluarItems];
    if (filterLampiran === 'ada') return base.filter((i) => (i.lampiran?.length ?? 0) > 0);
    if (filterLampiran === 'belum') return base.filter((i) => (i.lampiran?.length ?? 0) === 0);
    return base;
  }, [activeTab, masukItems, keluarItems, filterLampiran]);

  // Panel daftar: gabungkan status loading/error kedua daftar yang tampil.
  const listPanel: 'loading' | 'error' | 'ready' =
    activeTab === 'masuk'
      ? masukStatus
      : activeTab === 'keluar'
        ? keluarStatus
        : masukStatus === 'loading' || keluarStatus === 'loading'
          ? 'loading'
          : masukStatus === 'error' || keluarStatus === 'error'
            ? 'error'
            : 'ready';
  const isListLoading = listPanel === 'loading';
  const listError =
    activeTab === 'masuk'
      ? masukError
      : activeTab === 'keluar'
        ? keluarError
        : masukError || keluarError;
  // Jenis kegagalan yang sama, untuk memilih subjudul panel error yang sesuai
  // (koneksi vs server vs layanan tidak tersedia).
  const listErrorKind: ApiErrorKind | null =
    activeTab === 'masuk'
      ? masukErrorKind
      : activeTab === 'keluar'
        ? keluarErrorKind
        : masukError
          ? masukErrorKind
          : keluarErrorKind;

  const listTotal =
    activeTab === 'masuk'
      ? pagination.total
      : activeTab === 'keluar'
        ? keluarPagination.total
        : pagination.total + keluarPagination.total;

  // Pagination yang ditampilkan mengikuti tab aktif.
  const listPagination = activeTab === 'keluar' ? keluarPagination : pagination;
  const listPage = activeTab === 'keluar' ? keluarPage : page;
  const setListPage = activeTab === 'keluar' ? setKeluarPage : setPage;
  const listPageLabel = activeTab === 'keluar' ? 'surat keluar' : 'surat masuk';

  // Statistik
  const totalMasuk = pagination.total;
  const totalKeluar = keluarPagination.total;
  const totalNonTTE = nonTteTotal ?? 0;

  // Role-based UI (Phase 2H-6: tulis hanya admin; pimpinan & petugas legacy
  // read-only). UI hiding BUKAN keamanan — backend tetap menjalankan
  // requireRole pada setiap request tulis.
  const canWrite = user !== null && (user.role === 'admin' || user.role === 'petugas');
  const isAdmin = user !== null && user.role === 'admin';
  const allLoadedItems = useMemo(() => [...masukItems, ...keluarItems], [masukItems, keluarItems]);
  const pendingDisposisiCount = useMemo(
    () => masukItems.filter((s) => s.statusDisposisi !== 'Selesai Ditindaklanjuti').length,
    [masukItems]
  );

  const savedViews = DEFAULT_SAVED_VIEWS;
  const savedViewCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const sv of savedViews) {
      counts[sv.id] = allLoadedItems.filter((s) => {
        if (sv.filterStatus === 'pending_disposisi') {
          return s.jenis === 'masuk' && s.statusDisposisi !== 'Selesai Ditindaklanjuti';
        }
        if (sv.filterKategori && s.kategori !== sv.filterKategori) return false;
        if (sv.filterTag) {
          const matchAuto =
            (sv.filterTag === 'Penting' && (s.sifatSurat === 'Penting' || s.sifatSurat === 'Segera')) ||
            (sv.filterTag === 'Disposisi' && s.jenis === 'masuk' && s.statusDisposisi !== 'Selesai Ditindaklanjuti');
          if (!matchAuto) return false;
        }
        return true;
      }).length;
    }
    return counts;
  }, [allLoadedItems, savedViews]);

  const activeSavedView = useMemo(
    () => (activeSavedViewId ? savedViews.find((v) => v.id === activeSavedViewId) || null : null),
    [activeSavedViewId, savedViews]
  );

  const displayedDocItems = useMemo(() => {
    if (!activeSavedView) return visibleItems;
    return allLoadedItems.filter((s) => {
      if (activeSavedView.filterStatus === 'pending_disposisi') {
        return s.jenis === 'masuk' && s.statusDisposisi !== 'Selesai Ditindaklanjuti';
      }
      if (activeSavedView.filterKategori && s.kategori !== activeSavedView.filterKategori) return false;
      if (activeSavedView.filterTag) {
        const matchAuto =
          (activeSavedView.filterTag === 'Penting' && (s.sifatSurat === 'Penting' || s.sifatSurat === 'Segera')) ||
          (activeSavedView.filterTag === 'Disposisi' && s.jenis === 'masuk' && s.statusDisposisi !== 'Selesai Ditindaklanjuti');
        if (!matchAuto) return false;
      }
      return true;
    });
  }, [activeSavedView, visibleItems, allLoadedItems]);

  const handleNavigateView = (next: AppViewKey) => {
    if (next === 'surat') {
      setActiveSavedViewId(null);
      setActiveTab('semua');
    }
    setActiveView(next);
  };

  const handleSelectSavedView = (sv: SavedViewItem) => {
    setActiveSavedViewId(sv.id);
    setViewMode(sv.defaultMode);
    setActiveView('surat');
  };

  const handleAddTag = (tag: Omit<TagItem, 'id'>) => {
    const next = [...tags, { ...tag, id: `tag-${Date.now()}` }];
    setTags(next);
    saveTags(next);
  };

  const handleDeleteTag = (id: string) => {
    const next = tags.filter((t) => t.id !== id);
    setTags(next);
    saveTags(next);
  };

  const handleCreateShareLink = (data: Omit<ShareLinkItem, 'id' | 'slug' | 'createdAt' | 'hits'>) => {
    const next: ShareLinkItem[] = [
      {
        ...data,
        id: `sh-${Date.now()}`,
        slug: Math.random().toString(36).slice(2, 8),
        createdAt: new Date().toISOString(),
        hits: 0,
      },
      ...shareLinks,
    ];
    setShareLinks(next);
    saveShareLinks(next);
  };

  const handleRevokeShareLink = (id: string) => {
    const next = shareLinks.filter((l) => l.id !== id);
    setShareLinks(next);
    saveShareLinks(next);
  };

  const handleDismissTask = (id: string) => {
    const next = tasks.filter((t) => t.id !== id);
    setTasks(next);
    saveTasks(next);
  };

  const handleDismissAllTasks = () => {
    setTasks([]);
    saveTasks([]);
  };

  const handleRestoreTrash = (ids: string[]) => {
    const next = trashItems.filter((t) => !ids.includes(t.id));
    setTrashItems(next);
    saveTrash(next);
  };

  const handleDeleteTrashPermanent = (ids: string[]) => {
    const next = trashItems.filter((t) => !ids.includes(t.id));
    setTrashItems(next);
    saveTrash(next);
  };

  const handleEmptyTrash = () => {
    setTrashItems([]);
    saveTrash([]);
  };

  const attrTab: AttributeTab =
    activeView === 'attr_koresponden'
      ? 'koresponden'
      : activeView === 'attr_jenis'
        ? 'jenis'
        : activeView === 'attr_ordner'
          ? 'ordner'
          : 'label';

  const docHeading = activeSavedView
    ? activeSavedView.title
    : activeTab === 'masuk'
      ? 'Surat Masuk'
      : activeTab === 'keluar'
        ? 'Surat Keluar'
        : 'Dokumen';

  return (
    <div className="min-h-screen font-sans flex flex-col" style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      {!authChecked ? (
        <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-5 h-5 animate-spin mr-2 text-brand" />
          Memeriksa sesi login...
        </div>
      ) : !user ? (
        showLogin ? (
          <LoginForm
            onLogin={handleLogin}
            notice={authNotice}
            onBack={() => setShowLogin(false)}
          />
        ) : (
          <LandingHome
            onGoLogin={() => setShowLogin(true)}
            darkMode={settings.darkMode}
            onToggleDarkMode={() =>
              setSettings((prev) => ({ ...prev, darkMode: !prev.darkMode }))
            }
          />
        )
      ) : (
        <div className="min-h-screen flex flex-col">
          <Topbar
            user={user}
            searchQuery={searchQuery}
            onSearchChange={(val) => setSearchQuery(val)}
            onSearchSubmit={() => {
              setActiveSavedViewId(null);
              setActiveView('surat');
            }}
            onOpenUpload={() => handleOpenBatchModal('masuk')}
            onOpenMobileMenu={() => setIsSidebarOpenMobile(true)}
            onGoDashboard={() => setActiveView('beranda')}
            onOpenLan={() => setIsLanModalOpen(true)}
            onOpenSettings={() => setActiveView('settings')}
            onToggleDarkMode={() => setSettings((prev) => ({ ...prev, darkMode: !prev.darkMode }))}
            darkMode={settings.darkMode}
            language={settings.language}
            pendingCount={pendingDisposisiCount}
            onLogout={handleLogout}
            searchInputRef={searchInputRef}
          />

          <Sidebar
            activeView={activeView}
            activeSavedViewId={activeSavedViewId}
            savedViews={savedViews}
            savedViewCounts={savedViewCounts}
            onNavigateView={handleNavigateView}
            onSelectSavedView={handleSelectSavedView}
            user={user}
            settings={settings}
            onToggleSlim={() => setSettings((prev) => ({ ...prev, slimSidebar: !prev.slimSidebar }))}
            tasksCount={isAdmin ? tasks.length : tasks.filter((t) => t.ownerUsername === user.username || t.sumber === 'Sistem').length}
            trashCount={trashItems.length}
            shareCount={shareLinks.length}
            needsMonthlyBackup={lastBackupMonth !== new Date().toISOString().slice(0, 7)}
            onOpenBackupModal={() => setIsBackupModalOpen(true)}
            onOpenLanModal={() => setIsLanModalOpen(true)}
            isOpenMobile={isSidebarOpenMobile}
            onCloseMobile={() => setIsSidebarOpenMobile(false)}
          />

          <main
            className={`flex-1 pt-[58px] transition-[margin] duration-150 ${
              settings.slimSidebar ? 'lg:ml-[60px]' : 'lg:ml-[264px]'
            }`}
          >
            <div className="w-full px-4 sm:px-7 py-6 space-y-5">
              {activeView === 'beranda' ? (
                <DashboardPaperless
                  user={user}
                  items={dashboardItems ?? allLoadedItems}
                  totalMasuk={totalMasuk}
                  totalKeluar={totalKeluar}
                  totalNonTte={totalNonTTE}
                  dateFormat={settings.dateFormat}
                  language={settings.language}
                  tags={tags}
                  suratTagMap={suratTagMap}
                  onOpenDetail={handleSelectDetail}
                  onOpenUpload={() => handleOpenBatchModal('masuk')}
                  onOpenAllDocs={() => handleNavigateView('surat')}
                  onOpenDisposisiView={() => handleSelectSavedView(savedViews[0])}
                  onExportCsv={() =>
                    exportToCSV(allLoadedItems, `rekap_arsip_surat_${new Date().toISOString().slice(0, 10)}`)
                  }
                  onPrintAgenda={() => printBukuAgenda(allLoadedItems, 'Buku Agenda Arsip Surat')}
                  onPrintQr={(item) => printLabelOrdner([item], `Label QR ${item.nomorSurat}`)}
                />
              ) : activeView === 'analytics' ? (
                <AnalyticsView items={allLoadedItems} />
              ) : activeView === 'users' && isAdmin ? (
                <UserManagementView
                  currentUserId={user.id}
                  onSessionExpired={handleSessionExpired}
                />
              ) : activeView === 'dashboard' && user.role === 'pimpinan' ? (
                <DashboardPimpinan
                  onNavigate={(tab) => {
                    setActiveTab(tab);
                    setActiveSavedViewId(null);
                    setActiveView('surat');
                  }}
                  onSessionExpired={handleSessionExpired}
                />
              ) : activeView === 'audit' && isAdmin ? (
                <AuditLogView onSessionExpired={handleSessionExpired} />
              ) : ['attr_label', 'attr_koresponden', 'attr_jenis', 'attr_ordner'].includes(activeView) ? (
                <AttributesView
                  activeTab={attrTab}
                  onChangeTab={(t) =>
                    setActiveView(
                      t === 'koresponden'
                        ? 'attr_koresponden'
                        : t === 'jenis'
                          ? 'attr_jenis'
                          : t === 'ordner'
                            ? 'attr_ordner'
                            : 'attr_label'
                    )
                  }
                  items={allLoadedItems}
                  tags={tags}
                  suratTagMap={suratTagMap}
                  isAdmin={isAdmin}
                  onAddTag={handleAddTag}
                  onDeleteTag={handleDeleteTag}
                  onFilterDocs={({ q, kategori }) => {
                    setActiveSavedViewId(null);
                    if (q !== undefined) setSearchQuery(q);
                    if (kategori !== undefined) setSelectedKategori(kategori);
                    setActiveView('surat');
                  }}
                />
              ) : activeView === 'share' ? (
                <ShareLinksView
                  links={shareLinks}
                  items={allLoadedItems}
                  onCreate={handleCreateShareLink}
                  onRevoke={handleRevokeShareLink}
                />
              ) : activeView === 'tasks' ? (
                <TasksView
                  tasks={tasks}
                  isAdmin={isAdmin}
                  currentUsername={user.username}
                  autoRefresh={settings.autoRefreshTasks}
                  onToggleAutoRefresh={(next) => setSettings((prev) => ({ ...prev, autoRefreshTasks: next }))}
                  onDismissOne={handleDismissTask}
                  onDismissAll={handleDismissAllTasks}
                />
              ) : activeView === 'trash' && isAdmin ? (
                <TrashView
                  items={trashItems}
                  onRestore={handleRestoreTrash}
                  onDeletePermanent={handleDeleteTrashPermanent}
                  onEmptyTrash={handleEmptyTrash}
                />
              ) : activeView === 'settings' && isAdmin ? (
                <SettingsView
                  settings={settings}
                  onUpdate={(next) => setSettings(next)}
                  onSaved={() => {
                    setFlash(getUiCopy(settings.language).settingsSavedFlash);
                    setFlashIsError(false);
                  }}
                />
              ) : (
                <>
                  {/* Dokumen & Saved View Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-[28px] font-semibold tracking-tight">{docHeading}</h1>
                    <div className="flex flex-wrap items-center gap-2">
                      {/* View Mode Switcher */}
                      <div
                        className="inline-flex rounded-md border overflow-hidden"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                      >
                        <button
                          type="button"
                          onClick={() => setViewMode('table')}
                          title="Daftar"
                          className={`h-[36px] px-3 inline-flex items-center gap-1.5 text-[13px] border-r ${
                            viewMode === 'table' ? 'text-white font-semibold' : 'hover:bg-black/5'
                          }`}
                          style={{
                            borderColor: 'var(--border)',
                            backgroundColor: viewMode === 'table' ? 'var(--brand)' : 'transparent',
                          }}
                        >
                          <Table2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('grid')}
                          title="Kartu"
                          className={`h-[36px] px-3 inline-flex items-center gap-1.5 text-[13px] border-r ${
                            viewMode === 'grid' ? 'text-white font-semibold' : 'hover:bg-black/5'
                          }`}
                          style={{
                            borderColor: 'var(--border)',
                            backgroundColor: viewMode === 'grid' ? 'var(--brand)' : 'transparent',
                          }}
                        >
                          <LayoutGrid className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('detail')}
                          title="Rinci"
                          className={`h-[36px] px-3 inline-flex items-center gap-1.5 text-[13px] ${
                            viewMode === 'detail' ? 'text-white font-semibold' : 'hover:bg-black/5'
                          }`}
                          style={{
                            backgroundColor: viewMode === 'detail' ? 'var(--brand)' : 'transparent',
                          }}
                        >
                          <BookOpen className="w-4 h-4" />
                        </button>
                      </div>

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              exportToCSV(displayedDocItems, `rekap_${activeSavedViewId || activeTab}_${new Date().toISOString().slice(0, 10)}`)
                            }
                            className="h-[36px] px-3 rounded-md border text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-black/5"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                          >
                            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                            <span className="hidden sm:inline">Ekspor Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => printBukuAgenda(displayedDocItems, docHeading)}
                            className="h-[36px] px-3 rounded-md border text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-black/5"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                          >
                            <Printer className="w-4 h-4" />
                            <span className="hidden sm:inline">Buku Agenda</span>
                          </button>
                        </>
                      )}

                      {canWrite && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setDefaultJenisTambah(activeTab === 'keluar' ? 'keluar' : 'masuk');
                              setBatchInitialFiles([]);
                              setIsBatchModalOpen(true);
                            }}
                            className="h-[36px] px-3 rounded-md border text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-black/5"
                            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                            title="Unggah banyak file sekaligus (1 file = 1 surat terpisah)"
                          >
                            <Upload className="w-4 h-4 text-brand" />
                            <span className="hidden sm:inline">Unggah Massal</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenTambahModal(activeTab === 'keluar' ? 'keluar' : 'masuk')}
                            className="h-[36px] px-3.5 rounded-md text-white text-[13px] font-semibold inline-flex items-center gap-1.5"
                            style={{ backgroundColor: 'var(--brand)' }}
                          >
                            <Plus className="w-4 h-4" />
                            <span>Catat Surat</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Filter Bar */}
                  <FilterBar
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    selectedKategori={selectedKategori}
                    setSelectedKategori={setSelectedKategori}
                    filterTipeTtd={filterTipeTtd}
                    setFilterTipeTtd={setFilterTipeTtd}
                    filterBulan={filterBulan}
                    setFilterBulan={setFilterBulan}
                    filterTahun={filterTahun}
                    setFilterTahun={setFilterTahun}
                    filterTanggalDari={filterTanggalDari}
                    setFilterTanggalDari={setFilterTanggalDari}
                    filterTanggalSampai={filterTanggalSampai}
                    setFilterTanggalSampai={setFilterTanggalSampai}
                    filterLampiran={filterLampiran}
                    setFilterLampiran={setFilterLampiran}
                    onResetFilter={handleResetFilters}
                  />

                  <div className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
                    {displayedDocItems.length} dokumen
                  </div>

                  {listPanel === 'loading' ? (
                    <div
                      className="rounded-lg border p-12 text-center space-y-2"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <Loader2 className="w-7 h-7 animate-spin mx-auto text-brand" />
                      <p className="text-sm font-medium">Memuat dokumen...</p>
                    </div>
                  ) : listPanel === 'error' ? (
                    <div
                      className="rounded-lg border border-rose-300 p-10 text-center space-y-3"
                      style={{ backgroundColor: 'var(--surface)' }}
                    >
                      <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto" />
                      <h3 className="text-sm font-bold">{listError}</h3>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{hintGagalDaftar(listErrorKind)}</p>
                      <button
                        onClick={() => setRefreshTick((t) => t + 1)}
                        className="px-4 py-2 rounded-md text-xs font-semibold text-white"
                        style={{ backgroundColor: 'var(--brand)' }}
                      >
                        Coba lagi
                      </button>
                    </div>
                  ) : displayedDocItems.length === 0 ? (
                    <div
                      className="rounded-lg border p-12 text-center space-y-3"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <FolderSearch className="w-8 h-8 mx-auto opacity-40" />
                      <h3 className="text-sm font-semibold">Tidak ada dokumen yang sesuai filter</h3>
                      <button
                        onClick={() => {
                          setActiveSavedViewId(null);
                          handleResetFilters();
                        }}
                        className="px-4 py-2 rounded-md text-xs font-semibold border border-brand text-brand hover:bg-brand-soft"
                      >
                        Reset Filter
                      </button>
                    </div>
                  ) : viewMode === 'table' ? (
                    <SuratTable
                      items={displayedDocItems}
                      onSelect={handleSelectDetail}
                      onPreviewLampiran={(selected) => {
                        if (selected.lampiran && selected.lampiran.length > 0) {
                          openPreviewAttachment(selected.lampiran[0].url, selected.lampiran[0].namaFile);
                        }
                      }}
                    />
                  ) : viewMode === 'detail' ? (
                    <div className="space-y-3">
                      {displayedDocItems.map((s) => (
                        <div
                          key={`${s.jenis}-${s.id}`}
                          onClick={() => handleSelectDetail(s)}
                          className="rounded-lg border p-4 grid grid-cols-1 md:grid-cols-[150px_minmax(0,1fr)_auto] gap-4 items-center cursor-pointer hover:border-brand transition-colors"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                        >
                          <div
                            className="hidden md:block relative w-[150px] h-[168px] rounded-md border overflow-hidden shrink-0"
                            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                          >
                            <SuratMiniPreview item={s} />
                            <span
                              className="absolute bottom-1 right-1 text-[8px] font-bold uppercase px-1.5 py-0.5 rounded border border-brand text-brand shadow-xs pointer-events-none"
                              style={{ backgroundColor: 'var(--surface)' }}
                            >
                              {s.jenis}
                            </span>
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="font-semibold text-[15px] text-brand truncate">
                              {(s.jenis === 'masuk' ? s.asalPengirim : s.tujuanSurat) || 'Surat'}: {s.perihal}
                            </div>
                            <div className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                              {s.nomorSurat} · {s.kategori} · {formatTanggalId(s.tanggalDiterimaAtauKirim || s.tanggalSurat, settings.dateFormat, settings.language)}
                            </div>
                            {s.ringkasanIsi && (
                              <p className="text-xs line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                                {s.ringkasanIsi}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {s.jenis === 'masuk' && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700">
                                {s.statusDisposisi || 'Belum Didisposisi'}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {displayedDocItems.map((item) => (
                        <SuratCard
                          key={`${item.jenis}-${item.id}`}
                          item={item}
                          onSelect={handleSelectDetail}
                          onPreviewLampiran={(selected) => {
                            if (selected.lampiran && selected.lampiran.length > 0) {
                              openPreviewAttachment(selected.lampiran[0].url, selected.lampiran[0].namaFile);
                            }
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {!activeSavedView && listPanel === 'ready' && listPagination.total > 0 && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                    >
                      <span style={{ color: 'var(--text-muted)' }}>
                        Halaman <strong>{listPage}</strong> dari <strong>{listPagination.totalPages}</strong> — total{' '}
                        <strong>{listPagination.total}</strong> {listPageLabel}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setListPage((p) => Math.max(1, p - 1))}
                          disabled={isListLoading || listPage <= 1}
                          className="px-3 py-1.5 rounded-md border font-medium disabled:opacity-40"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          Sebelumnya
                        </button>
                        <button
                          onClick={() => setListPage((p) => p + 1)}
                          disabled={isListLoading || listPage >= listPagination.totalPages}
                          className="px-3 py-1.5 rounded-md border font-medium disabled:opacity-40"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          Selanjutnya
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </main>

          {/* Modals */}
          <ModalDetailSurat
            item={selectedDetailItem}
            isLoading={detailLoading}
            error={detailError}
            onRetry={handleRetryDetail}
            onClose={handleCloseDetail}
            onAddDisposisi={handleAddDisposisi}
            onPreviewLampiranUrl={(url, title) => openPreviewAttachment(url, title)}
            canManageLampiran={canWrite}
            canManageSurat={canWrite}
            onEditSurat={handleOpenEditSurat}
            onDeleteSurat={handleHapusSurat}
          />

          <ModalTambahSurat
            isOpen={isTambahModalOpen || editingItem !== null}
            onClose={() => {
              setIsTambahModalOpen(false);
              setEditingItem(null);
            }}
            defaultJenis={defaultJenisTambah}
            items={[...masukItems, ...keluarItems]}
            onSave={handleSaveSurat}
            editItem={editingItem}
            onUbah={handleUbahSurat}
            onSwitchToBatch={(files, targetJenis) => {
              setDefaultJenisTambah(targetJenis);
              setBatchInitialFiles(files);
              setIsBatchModalOpen(true);
            }}
          />

          <BatchUploadModal
            isOpen={isBatchModalOpen}
            onClose={() => {
              setIsBatchModalOpen(false);
              setBatchInitialFiles([]);
            }}
            defaultJenis={defaultJenisTambah}
            initialFiles={batchInitialFiles}
            ownerUsername={user.username}
            onTasksChange={(next) => setTasks(next)}
            onComplete={({ created, failed }) => {
              setPage(1);
              setKeluarPage(1);
              setRefreshTick((t) => t + 1);
              if (created > 0 && failed === 0) {
                showFlash(`${created} file berhasil diarsipkan sebagai ${created} surat terpisah.`);
              } else if (created > 0 && failed > 0) {
                showFlash(`${created} surat berhasil, ${failed} gagal. Cek rincian di menu Tasks.`, true);
              } else if (failed > 0) {
                showFlash(`Gagal mengunggah ${failed} file. Cek rincian di menu Tasks.`, true);
              }
            }}
            onOpenTasks={() => {
              setIsBatchModalOpen(false);
              setBatchInitialFiles([]);
              setActiveView('tasks');
            }}
            onUnauthorized={handleSessionExpired}
          />

          <RancanganCapstoneModal
            isOpen={isRancanganModalOpen}
            onClose={() => setIsRancanganModalOpen(false)}
          />

          <LanInfoModal
            isOpen={isLanModalOpen}
            onClose={() => setIsLanModalOpen(false)}
          />

          <BackupBulananModal
            isOpen={isBackupModalOpen}
            onClose={() => setIsBackupModalOpen(false)}
            items={[...masukItems, ...keluarItems]}
            onBackupDone={(periodKey) => setLastBackupMonth(periodKey)}
          />

          <ImagePreviewModal
            url={previewAttachment ? previewAttachment.url : null}
            title={previewAttachment ? previewAttachment.title : ''}
            onClose={closePreviewAttachment}
          />
        </div>
      )}

      {/* Notifikasi sukses/peringatan (feedback aksi) */}
      {flash && (
        <div
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg ${
            flashIsError ? 'bg-rose-600' : 'bg-emerald-600'
          }`}
        >
          {flashIsError ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
          <span>{flash}</span>
          <button
            onClick={() => setFlash('')}
            className={`ml-2 hover:text-white font-bold ${flashIsError ? 'text-rose-100' : 'text-emerald-100'}`}
            aria-label="Tutup notifikasi"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}