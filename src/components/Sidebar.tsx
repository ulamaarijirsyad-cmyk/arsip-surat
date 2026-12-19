import React from 'react';
import {
  FileText,
  Inbox,
  Send,
  Layers,
  Wifi,
  Printer,
  Download,
  User,
  LogOut,
  X,
  Building2,
  ShieldAlert,
  BarChart3,
  Users,
  QrCode,
  Archive,
  Home,
} from 'lucide-react';
import { AuthUser, SuratItem } from '../types';
import { exportToCSV } from '../mockData';
import { printBukuAgenda, printLabelOrdner } from '../lib/printDisposisi';

interface SidebarProps {
  activeTab: 'semua' | 'masuk' | 'keluar';
  setActiveTab: (tab: 'semua' | 'masuk' | 'keluar') => void;
  activeView: 'beranda' | 'surat' | 'analytics' | 'users' | 'audit' | 'dashboard';
  setActiveView: (view: 'beranda' | 'surat' | 'analytics' | 'users' | 'audit' | 'dashboard') => void;
  items: SuratItem[];
  visibleItems: SuratItem[];
  masukCount: number;
  keluarCount: number;
  nonTteCount: number;
  user: AuthUser | null;
  onLogout: () => void;
  onOpenRancanganModal?: () => void;
  onOpenLanModal: () => void;
  onOpenBackupModal?: () => void;
  needsMonthlyBackup?: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  activeView,
  setActiveView,
  items,
  visibleItems,
  masukCount,
  keluarCount,
  nonTteCount,
  user,
  onLogout,
  onOpenLanModal,
  onOpenBackupModal,
  needsMonthlyBackup = false,
  isOpenMobile,
  onCloseMobile,
}) => {
  const handleSelectTab = (tab: 'semua' | 'masuk' | 'keluar') => {
    setActiveTab(tab);
    setActiveView('surat');
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 w-64 select-none">
      {/* Brand */}
      <div className="px-4 py-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center min-w-0">
          <img
            src="/siarsip-banner-dark.png"
            alt="SI-ARSIP"
            className="h-9 w-auto object-contain"
          />
        </div>
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Arsip Surat
          </p>
          <nav className="space-y-1">
            <button
              onClick={() => {
                setActiveView('beranda');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                activeView === 'beranda'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Home className="w-4 h-4" />
              <span>Beranda</span>
            </button>

            <button
              onClick={() => handleSelectTab('semua')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                activeView === 'surat' && activeTab === 'semua'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers className="w-4 h-4" />
                <span>Semua Surat</span>
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-200 font-mono">
                {masukCount + keluarCount}
              </span>
            </button>

            <button
              onClick={() => handleSelectTab('masuk')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                activeView === 'surat' && activeTab === 'masuk'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Inbox className="w-4 h-4" />
                <span>Surat Masuk</span>
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-200 font-mono">
                {masukCount}
              </span>
            </button>

            <button
              onClick={() => handleSelectTab('keluar')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                activeView === 'surat' && activeTab === 'keluar'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Send className="w-4 h-4" />
                <span>Surat Keluar</span>
              </span>
              <span className="flex items-center gap-1">
                {nonTteCount > 0 && (
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400 text-amber-950 font-bold"
                    title="Non-TTE / Manual"
                  >
                    {nonTteCount}
                  </span>
                )}
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-200 font-mono">
                  {keluarCount}
                </span>
              </span>
            </button>

            <button
              onClick={() => {
                setActiveView('analytics');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                activeView === 'analytics'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-sky-400" />
              <span>Analitik &amp; Grafik</span>
            </button>

            {user?.role === 'pimpinan' && (
              <button
                onClick={() => {
                  setActiveView('dashboard');
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  activeView === 'dashboard'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Dashboard Pimpinan</span>
              </button>
            )}

            {user?.role === 'admin' && (
              <>
              <button
                onClick={() => {
                  setActiveView('users');
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  activeView === 'users'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Kelola Pengguna</span>
              </button>
              <button
                onClick={() => {
                  setActiveView('audit');
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  activeView === 'audit'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Audit Log</span>
              </button>
              </>
            )}
          </nav>
        </div>

        <div>
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Laporan &amp; Utilitas
          </p>
          <div className="space-y-1">
            <button
              onClick={() => {
                printBukuAgenda(visibleItems, 'Buku Agenda Arsip Surat');
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <Printer className="w-4 h-4 text-sky-400" />
              <span>Cetak Buku Agenda</span>
            </button>

            <button
              onClick={() => {
                exportToCSV(items, `rekap_arsip_surat_${new Date().toISOString().slice(0, 10)}`);
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Ekspor Excel (.csv)</span>
            </button>

            <button
              onClick={() => {
                printLabelOrdner(visibleItems, 'Label Ordner Arsip Surat');
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <QrCode className="w-4 h-4 text-violet-400" />
              <span>Cetak Label / QR Ordner</span>
            </button>

            {user?.role === 'admin' && (
            <button
              onClick={() => {
                onOpenBackupModal?.();
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Archive className="w-4 h-4 text-amber-400" />
                <span>Backup Bulanan</span>
              </span>
              {needsMonthlyBackup && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"
                  title="Belum backup bulan ini"
                />
              )}
            </button>
            )}

            <button
              onClick={() => {
                onOpenLanModal();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <Wifi className="w-4 h-4 text-emerald-400" />
              <span>Akses WiFi Kantor (LAN)</span>
            </button>

          </div>
        </div>
      </div>

      {/* Status LAN & User Profile */}
      <div className="p-3 border-t border-slate-800 space-y-2.5 bg-slate-950/40">
        <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="truncate">Mode LAN Kantor </span>
        </div>

        {user && (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center text-blue-400 shrink-0">
                <User className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {user.full_name || user.username}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-blue-300 font-semibold">
                  {user.role}
                </div>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition-colors"
              title="Keluar"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{navContent}</aside>

      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};