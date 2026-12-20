import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Upload,
  Wifi,
  Bell,
  User,
  LogOut,
  Settings,
  Sun,
  Moon,
  Menu,
} from 'lucide-react';
import { AuthUser } from '../types';

interface TopbarProps {
  user: AuthUser;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: () => void;
  onOpenUpload: () => void;
  onOpenMobileMenu: () => void;
  onGoDashboard: () => void;
  onOpenLan: () => void;
  onOpenSettings: () => void;
  onToggleDarkMode: () => void;
  darkMode: boolean;
  pendingCount: number;
  onLogout: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export const Topbar: React.FC<TopbarProps> = ({
  user,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onOpenUpload,
  onOpenMobileMenu,
  onGoDashboard,
  onOpenLan,
  onOpenSettings,
  onToggleDarkMode,
  darkMode,
  pendingCount,
  onLogout,
  searchInputRef,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const isAdmin = user.role === 'admin';
  const canWrite = user.role === 'admin' || user.role === 'petugas';

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <header
      className="fixed top-0 left-0 right-0 z-40 h-[58px] text-white flex items-center gap-3 px-3.5 shadow-sm select-none"
      style={{ backgroundColor: 'var(--brand)' }}
    >
      {/* Mobile menu */}
      <button
        type="button"
        onClick={onOpenMobileMenu}
        className="lg:hidden p-2 rounded-md hover:bg-white/15 transition-colors"
        aria-label="Buka menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Brand */}
      <button
        type="button"
        onClick={onGoDashboard}
        className="flex items-center gap-2.5 lg:w-[238px] shrink-0 text-left py-1 px-1 rounded-md hover:bg-white/10 transition-colors"
      >
        <div className="w-8 h-8 rounded-md bg-white/20 border border-white/30 flex items-center justify-center font-extrabold text-xs tracking-tight">
          SA
        </div>
        <div className="hidden sm:block leading-tight min-w-0">
          <div className="font-bold text-[15px] tracking-wide truncate">SI-ARSIP</div>
          <div className="text-[10px] text-white/80 tracking-wider truncate">
            ARSIP SURAT OPERASIONAL
          </div>
        </div>
      </button>

      {/* Center Search + Upload */}
      <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="relative flex-1 max-w-[580px]"
        >
          <Search className="w-4 h-4 text-white/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Cari nomor surat, perihal, instansi..."
            className="w-full h-[38px] pl-9 pr-16 rounded-md bg-black/20 border border-white/25 text-white placeholder:text-white/75 text-sm outline-none focus:bg-black/30 focus:border-white/60 transition-colors"
          />
          <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/15 border border-white/25 text-white/90 pointer-events-none">
            Ctrl+K
          </kbd>
        </form>

        {canWrite && (
          <button
            type="button"
            onClick={onOpenUpload}
            className="h-[38px] px-3.5 rounded-md bg-white/15 hover:bg-white/25 border border-white/30 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span className="hidden sm:inline">Unggah</span>
          </button>
        )}
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1 shrink-0" ref={menuRef}>
        {isAdmin && (
          <button
            type="button"
            onClick={onOpenLan}
            title="Akses WiFi Kantor (LAN)"
            className="w-9 h-9 rounded-md flex items-center justify-center hover:bg-white/15 transition-colors"
          >
            <Wifi className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onGoDashboard}
          title={pendingCount > 0 ? `${pendingCount} surat menunggu disposisi` : 'Tidak ada notifikasi baru'}
          className="relative w-9 h-9 rounded-md flex items-center justify-center hover:bg-white/15 transition-colors"
        >
          <Bell className="w-4 h-4" />
          {pendingCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-400 border border-white/80" />
          )}
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="h-[38px] px-2.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 inline-flex items-center gap-2 text-sm font-medium transition-colors"
          >
            <User className="w-4 h-4" />
            <span className="hidden md:inline max-w-[140px] truncate">
              {user.full_name || user.username}
            </span>
            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white/20">
              {user.role}
            </span>
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 mt-2 w-60 rounded-lg shadow-xl border p-1.5 z-50"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <div className="px-3 py-2 border-b mb-1" style={{ borderColor: 'var(--border)' }}>
                <div className="text-sm font-semibold truncate">{user.full_name || user.username}</div>
                <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                  @{user.username} · {user.role.toUpperCase()}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onToggleDarkMode();
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover:bg-black/5 transition-colors text-left"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenSettings();
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover:bg-black/5 transition-colors text-left"
                >
                  <Settings className="w-4 h-4" />
                  <span>Pengaturan</span>
                </button>
              )}

              <div className="border-t my-1" style={{ borderColor: 'var(--border)' }} />

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-rose-600 hover:bg-rose-500/10 transition-colors text-left font-medium"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
