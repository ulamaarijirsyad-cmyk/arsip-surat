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
  Wifi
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
import { Sidebar } from './components/Sidebar';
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
import { ModalDetailSurat } from './components/ModalDetailSurat';
import { RancanganCapstoneModal } from './components/RancanganCapstoneModal';
import { ImagePreviewModal } from './components/ImagePreviewModal';
import { BackupBulananModal, LAST_BACKUP_MONTH_KEY } from './components/BackupBulananModal';
import { LoginForm } from './components/LoginForm';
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
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [isSidebarOpenMobile, setIsSidebarOpenMobile] = useState(false);
  const [isLanModalOpen, setIsLanModalOpen] = useState(false);
  /** Tampilan aktif: daftar surat (default), Audit Log (admin, 2H-5),
   *  atau Dashboard Pemimpin (pimpinan, 2H-7). */
  const [activeView, setActiveView] = useState<'beranda' | 'surat' | 'analytics' | 'users' | 'audit' | 'dashboard'>('beranda');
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
    setActiveView('beranda');
    setMasukItems([]);
    setPagination({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
    setMasukStatus('loading');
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
  const requestSeqRef = useRef(0);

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
    handleCloseDetail();
    setRefreshTick(t => t + 1);
    showFlash(item.jenis === 'keluar' ? 'Surat keluar berhasil dihapus.' : 'Surat masuk berhasil dihapus.');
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
  const canWrite = user !== null && user.role === 'admin';

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans flex flex-col">
      {!authChecked ? (
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin mr-2 text-blue-600" />
          Memeriksa sesi login...
        </div>
      ) : !user ? (
        <LoginForm onLogin={handleLogin} notice={authNotice} />
      ) : (
        <div className="min-h-screen flex bg-gradient-to-br from-slate-100 via-blue-50/45 to-teal-50/35">
          {/* Sidebar Navigasi Kiri */}
          <Sidebar
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            activeView={activeView}
            setActiveView={setActiveView}
            items={[...masukItems, ...keluarItems]}
            visibleItems={visibleItems}
            masukCount={pagination.total}
            keluarCount={keluarPagination.total}
            nonTteCount={nonTteTotal ?? 0}
            user={user}
            onLogout={handleLogout}
            onOpenRancanganModal={() => setIsRancanganModalOpen(true)}
            onOpenLanModal={() => setIsLanModalOpen(true)}
            onOpenBackupModal={() => setIsBackupModalOpen(true)}
            needsMonthlyBackup={lastBackupMonth !== new Date().toISOString().slice(0, 7)}
            isOpenMobile={isSidebarOpenMobile}
            onCloseMobile={() => setIsSidebarOpenMobile(false)}
          />

          <div className="flex-1 flex flex-col min-w-0">
            {/* Compact Top Action Bar */}
            <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-20 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsSidebarOpenMobile(true)}
                  className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                  aria-label="Buka menu navigasi"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div>
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    {activeView === 'beranda'
                      ? 'Beranda'
                      : activeView === 'analytics'
                      ? 'Analitik & Grafik Arsip'
                      : activeView === 'users'
                        ? 'Kelola Pengguna Sistem'
                        : activeView === 'audit'
                          ? 'Audit Log Aktivitas'
                          : activeView === 'dashboard'
                        ? 'Dashboard Pimpinan'
                        : activeTab === 'semua'
                          ? 'Semua Arsip Surat'
                          : activeTab === 'masuk'
                            ? 'Arsip Surat Masuk'
                            : 'Arsip Surat Keluar'}
                  </h1>
                  <p className="text-xs text-slate-500">
                    {activeView === 'beranda'
                      ? 'Ringkasan arsip, disposisi, dan aktivitas surat kantor hari ini'
                      : 'Pencarian arsip, pelacakan disposisi, dan dokumentasi lampiran fisik/PDF kantor'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeView === 'surat' && (
                  <button
                    type="button"
                    onClick={() => printBukuAgenda(visibleItems, 'Buku Agenda Arsip Surat')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg border border-slate-300 transition-colors"
                    title="Cetak Buku Agenda resmi dari daftar surat saat ini"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-600" />
                    <span className="hidden sm:inline">Cetak Agenda</span>
                  </button>
                )}

                {activeView === 'surat' && canWrite && (
                  <>
                    <button
                      id="btn-tambah-surat-masuk"
                      onClick={() => handleOpenTambahModal('masuk')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Surat Masuk</span>
                    </button>
                    <button
                      id="btn-tambah-surat-keluar"
                      onClick={() => handleOpenTambahModal('keluar')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Surat Keluar</span>
                    </button>
                  </>
                )}
              </div>
            </header>

            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activeView}-${activeTab}-${viewMode}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-5"
                >
              {activeView === 'beranda' ? (
                <BerandaView
                  user={user}
                  items={[...masukItems, ...keluarItems]}
                  loading={masukStatus === 'loading' || keluarStatus === 'loading'}
                  totalMasuk={totalMasuk}
                  totalKeluar={totalKeluar}
                  totalNonTte={totalNonTTE}
                  canWrite={canWrite}
                  needsMonthlyBackup={lastBackupMonth !== new Date().toISOString().slice(0, 7)}
                  onOpenDetail={handleSelectDetail}
                  onNavigate={(tab) => {
                    setActiveTab(tab);
                    setActiveView('surat');
                  }}
                  onTambah={handleOpenTambahModal}
                  onOpenAnalytics={() => setActiveView('analytics')}
                  onPrintAgenda={() => printBukuAgenda([...masukItems, ...keluarItems], 'Buku Agenda Arsip Surat')}
                  onExportCsv={() => exportToCSV([...masukItems, ...keluarItems], `rekap_arsip_surat_${new Date().toISOString().slice(0, 10)}`)}
                  onPrintLabel={() => printLabelOrdner([...masukItems, ...keluarItems], 'Label Ordner Arsip Surat')}
                  onOpenBackup={() => setIsBackupModalOpen(true)}
                  onOpenLan={() => setIsLanModalOpen(true)}
                />
              ) : activeView === 'analytics' ? (
                <AnalyticsView items={[...masukItems, ...keluarItems]} />
              ) : activeView === 'users' && user.role === 'admin' ? (
                <UserManagementView
                  currentUserId={user.id}
                  onSessionExpired={handleSessionExpired}
                />
              ) : activeView === 'dashboard' && user.role === 'pimpinan' ? (
                <DashboardPimpinan
                  onNavigate={(tab) => {
                    setActiveTab(tab);
                    setActiveView('surat');
                  }}
                  onSessionExpired={handleSessionExpired}
                />
              ) : activeView === 'audit' && user.role === 'admin' ? (
                <AuditLogView onSessionExpired={handleSessionExpired} />
              ) : (
                <>
                  {/* Modern Quick Stat Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-gradient-to-br from-white to-blue-50/60 p-4 rounded-2xl border border-blue-200/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/25">
                        <Inbox className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">Surat Masuk</span>
                        <span className="text-xl font-bold text-slate-900"><CountUp value={totalMasuk} /> Dokumen</span>
                      </div>
                    </div>

                    <div className="bg-gradient-to-br from-white to-indigo-50/60 p-4 rounded-2xl border border-indigo-200/70 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/25">
                        <Send className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">Surat Keluar</span>
                        <span className="text-xl font-bold text-slate-900"><CountUp value={totalKeluar} /> Dokumen</span>
                      </div>
                    </div>

                    <div className="bg-gradient-to-br from-white to-amber-50/80 p-4 rounded-2xl border border-amber-200/80 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/25">
                        <FileCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 block">Surat Non-TTE</span>
                        <span className="text-xl font-bold text-amber-950"><CountUp value={totalNonTTE} /> Manual</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsLanModalOpen(true)}
                      className="bg-gradient-to-br from-white to-emerald-50/70 p-4 rounded-2xl border border-emerald-200/80 hover:border-emerald-400 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center gap-3.5 text-left"
                    >
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/25">
                        <Wifi className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">Jaringan Kantor</span>
                        <span className="text-xs font-bold text-emerald-700 block mt-0.5">WiFi LAN &rarr;</span>
                      </div>
                    </button>
                  </div>

                  {/* Filter and Search Bar */}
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

                  {/* Items Table / Grid View */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
                      <div className="flex items-center gap-3">
                        <span>
                          Menampilkan <strong>{visibleItems.length}</strong> dari <strong>{listTotal}</strong> surat terarsip
                        </span>
                        {searchQuery && (
                          <span>
                            Pencarian: <strong className="text-slate-800">"{searchQuery}"</strong>
                          </span>
                        )}
                      </div>

                      <div className="inline-flex items-center rounded-lg bg-white border border-slate-200 p-0.5 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => setViewMode('table')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                            viewMode === 'table'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Table2 className="w-3.5 h-3.5" />
                          <span>Tabel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('grid')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                            viewMode === 'grid'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" />
                          <span>Kartu</span>
                        </button>
                      </div>
                    </div>

                    {listPanel === 'loading' ? (
                      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                        <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
                        <p className="text-sm font-semibold text-slate-700">Memuat surat...</p>
                        <p className="text-xs text-slate-400">Mohon tunggu sebentar.</p>
                      </div>
                    ) : listPanel === 'error' ? (
                      <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center space-y-3">
                        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
                        <h3 className="text-sm font-bold text-slate-800">{listError}</h3>
                        <p className="text-xs text-slate-500">{hintGagalDaftar(listErrorKind)}</p>
                        <button
                          onClick={() => setRefreshTick(t => t + 1)}
                          className="px-4 py-2 bg-blue-50 text-blue-600 font-semibold text-xs rounded-lg hover:bg-blue-100 transition-colors"
                        >
                          Coba lagi
                        </button>
                      </div>
                    ) : visibleItems.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                          <FolderSearch className="w-6 h-6" />
                        </div>
                        <h3 className="text-sm font-bold text-slate-800">
                          Tidak ada surat yang sesuai dengan kriteria pencarian
                        </h3>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Coba gunakan kata kunci umum atau periksa filter yang aktif.
                        </p>
                        <button
                          onClick={handleResetFilters}
                          className="px-4 py-2 bg-blue-50 text-blue-600 font-semibold text-xs rounded-lg hover:bg-blue-100 transition-colors"
                        >
                          Reset Semua Filter
                        </button>
                      </div>
                    ) : viewMode === 'table' ? (
                      <SuratTable
                        items={visibleItems}
                        onSelect={handleSelectDetail}
                        onPreviewLampiran={(selected) => {
                          if (selected.lampiran && selected.lampiran.length > 0) {
                            openPreviewAttachment(
                              selected.lampiran[0].url,
                              selected.lampiran[0].namaFile
                            );
                          }
                        }}
                      />
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {visibleItems.map((item) => (
                          <SuratCard
                            key={`${item.jenis}-${item.id}`}
                            item={item}
                            onSelect={handleSelectDetail}
                            onPreviewLampiran={(selected) => {
                              if (selected.lampiran && selected.lampiran.length > 0) {
                                openPreviewAttachment(
                                  selected.lampiran[0].url,
                                  selected.lampiran[0].namaFile
                                );
                              }
                            }}
                          />
                        ))}
                      </div>
                    )}

                    {/* Pagination server-side */}
                    {listPanel === 'ready' && listPagination.total > 0 && (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white/85 backdrop-blur-md border border-slate-200/80 shadow-xs rounded-2xl px-4 py-3 text-xs">
                        <span className="text-slate-500">
                          Halaman <strong className="text-slate-800">{listPage}</strong> dari{' '}
                          <strong>{listPagination.totalPages}</strong> — total{' '}
                          <strong>{listPagination.total}</strong> {listPageLabel}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setListPage(p => Math.max(1, p - 1))}
                            disabled={isListLoading || listPage <= 1}
                            className="px-3 py-1.5 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Sebelumnya
                          </button>
                          <button
                            onClick={() => setListPage(p => p + 1)}
                            disabled={isListLoading || listPage >= listPagination.totalPages}
                            className="px-3 py-1.5 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Selanjutnya
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
                </motion.div>
              </AnimatePresence>
            </main>

            <footer className="bg-white/75 backdrop-blur-md border-t border-slate-200/80 py-3.5 mt-8 text-xs text-slate-500">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
                <span>SI-ARSIP Operasional Kantor — Mode WiFi/LAN Internal (Zero Cost)</span>
                <span className="text-slate-400">Kompatibel Lampiran SRIKANDI &amp; Non-TTE</span>
              </div>
            </footer>
          </div>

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