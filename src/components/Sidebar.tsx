import React, { useState } from 'react';
import {
  Home,
  FileText,
  Inbox,
  Star,
  Calendar,
  Layers,
  Tag,
  Users,
  Hash,
  Folder,
  Link2,
  ListChecks,
  Trash2,
  ShieldAlert,
  Wifi,
  Settings,
  ChevronsLeft,
  ChevronsRight,
  BarChart3,
  Archive,
  X,
} from 'lucide-react';
import { AuthUser } from '../types';
import { AppSettings, SavedViewItem } from '../lib/paperless';
import { getUiCopy } from '../lib/i18n';

export type AppViewKey =
  | 'beranda'
  | 'surat'
  | 'analytics'
  | 'dashboard'
  | 'users'
  | 'audit'
  | 'attr_label'
  | 'attr_koresponden'
  | 'attr_jenis'
  | 'attr_ordner'
  | 'share'
  | 'tasks'
  | 'trash'
  | 'settings';

interface SidebarProps {
  activeView: AppViewKey;
  activeSavedViewId: string | null;
  savedViews: SavedViewItem[];
  savedViewCounts: Record<string, number>;
  onNavigateView: (view: AppViewKey) => void;
  onSelectSavedView: (sv: SavedViewItem) => void;
  user: AuthUser;
  settings: AppSettings;
  onToggleSlim: () => void;
  tasksCount: number;
  trashCount: number;
  shareCount: number;
  needsMonthlyBackup?: boolean;
  onOpenBackupModal?: () => void;
  onOpenLanModal: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  activeSavedViewId,
  savedViews,
  savedViewCounts,
  onNavigateView,
  onSelectSavedView,
  user,
  settings,
  onToggleSlim,
  tasksCount,
  trashCount,
  shareCount,
  needsMonthlyBackup = false,
  onOpenBackupModal,
  onOpenLanModal,
  isOpenMobile,
  onCloseMobile,
}) => {
  const [attrOpen, setAttrOpen] = useState(true);
  const slim = settings.slimSidebar;
  const isAdmin = user.role === 'admin';
  const isPimpinan = user.role === 'pimpinan';
  const t = getUiCopy(settings.language);

  const navBtnClass = (isActive: boolean, isSub = false) =>
    `w-full flex items-center ${slim ? 'justify-center px-0 py-2.5' : isSub ? 'pl-8 pr-3 py-2' : 'px-3 py-2.5'} gap-3 rounded-[7px] text-[13.8px] font-medium transition-colors whitespace-nowrap ${
      isActive ? '' : 'hover:bg-white/8'
    }`;

  const navBtnStyle = (isActive: boolean): React.CSSProperties =>
    isActive
      ? {
          backgroundColor: 'color-mix(in srgb, var(--brand) 26%, transparent)',
          color: 'color-mix(in srgb, var(--brand) 52%, #86efac)',
          fontWeight: 600,
        }
      : { color: 'var(--sidebar-text)' };

  const badge = (count: number) =>
    !slim && count >= 0 ? (
      <span className="ml-1.5 text-[11px] font-semibold leading-tight px-[7px] py-[1px] rounded-full bg-white/12 text-slate-300">
        {count}
      </span>
    ) : null;

  const isInAttr = ['attr_label', 'attr_koresponden', 'attr_jenis', 'attr_ordner'].includes(activeView);

  const savedIcon = (id: string) => {
    if (id === 'disposisi') return <Inbox className="w-[17px] h-[17px] shrink-0" />;
    if (id === 'penting') return <Star className="w-[17px] h-[17px] shrink-0" />;
    return <Calendar className="w-[17px] h-[17px] shrink-0" />;
  };

  const navBody = (
    <div
      className="flex flex-col h-full border-r select-none transition-[width] duration-150"
      style={{
        width: slim ? 60 : 264,
        backgroundColor: 'var(--sidebar-bg)',
        borderColor: 'var(--sidebar-border)',
        color: 'var(--sidebar-text)',
      }}
    >
      {/* Mobile close header */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--sidebar-border)' }}>
        <span className="font-bold text-white text-sm">SI-ARSIP</span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        <button
          type="button"
          onClick={() => {
            onNavigateView('beranda');
            onCloseMobile();
          }}
          className={navBtnClass(activeView === 'beranda')}
          style={navBtnStyle(activeView === 'beranda')}
          title={t.navDashboard}
        >
          <Home className="w-[17px] h-[17px] shrink-0" />
          {!slim && <span>{t.navDashboard}</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            onNavigateView('surat');
            onCloseMobile();
          }}
          className={navBtnClass(activeView === 'surat' && !activeSavedViewId)}
          style={navBtnStyle(activeView === 'surat' && !activeSavedViewId)}
          title={t.navDocuments}
        >
          <FileText className="w-[17px] h-[17px] shrink-0" />
          {!slim && <span>{t.navDocuments}</span>}
        </button>

        {/* TAMPILAN DISIMPAN */}
        {settings.showSavedViewsInSidebar && (
          <div className="pt-4">
            {!slim && (
              <div className="px-3 pb-2 text-[10.5px] font-bold uppercase tracking-[0.75px]" style={{ color: 'var(--sidebar-muted)' }}>
                {t.navSavedViews}
              </div>
            )}
            <div className="space-y-0.5">
              {savedViews.map((sv) => {
                const active = activeView === 'surat' && activeSavedViewId === sv.id;
                return (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => {
                      onSelectSavedView(sv);
                      onCloseMobile();
                    }}
                    className={navBtnClass(active)}
                    style={navBtnStyle(active)}
                    title={t.savedViewTitles[sv.id] || sv.title}
                  >
                    {savedIcon(sv.id)}
                    {!slim && (
                      <span className="truncate">{t.savedViewTitles[sv.id] || sv.title}</span>
                    )}
                    {badge(savedViewCounts[sv.id] ?? 0)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* KELOLA */}
        <div className="pt-4">
          {!slim && (
            <div className="px-3 pb-2 text-[10.5px] font-bold uppercase tracking-[0.75px]" style={{ color: 'var(--sidebar-muted)' }}>
              {t.navManage}
            </div>
          )}

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onNavigateView('attr_label');
                onCloseMobile();
              }}
              className={navBtnClass(isInAttr)}
              style={navBtnStyle(isInAttr)}
              title={t.navAttributes}
            >
              <Layers className="w-[17px] h-[17px] shrink-0" />
              {!slim && (
                <>
                  <span>{t.navAttributes}</span>
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAttrOpen((v) => !v);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation();
                        setAttrOpen((v) => !v);
                      }
                    }}
                    className="ml-auto w-[18px] h-[18px] rounded-full border border-white/20 flex items-center justify-center text-xs leading-none hover:bg-white/10"
                    style={{ color: 'var(--sidebar-muted)' }}
                  >
                    {attrOpen ? '−' : '+'}
                  </span>
                </>
              )}
            </button>

            {!slim && attrOpen && (
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => { onNavigateView('attr_label'); onCloseMobile(); }}
                  className={navBtnClass(activeView === 'attr_label', true)}
                  style={navBtnStyle(activeView === 'attr_label')}
                >
                  <Tag className="w-[15.5px] h-[15.5px] shrink-0" />
                  <span>{t.navTags}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { onNavigateView('attr_koresponden'); onCloseMobile(); }}
                  className={navBtnClass(activeView === 'attr_koresponden', true)}
                  style={navBtnStyle(activeView === 'attr_koresponden')}
                >
                  <Users className="w-[15.5px] h-[15.5px] shrink-0" />
                  <span>{t.navCorrespondents}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { onNavigateView('attr_jenis'); onCloseMobile(); }}
                  className={navBtnClass(activeView === 'attr_jenis', true)}
                  style={navBtnStyle(activeView === 'attr_jenis')}
                >
                  <Hash className="w-[15.5px] h-[15.5px] shrink-0" />
                  <span>{t.navDocTypes}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { onNavigateView('attr_ordner'); onCloseMobile(); }}
                  className={navBtnClass(activeView === 'attr_ordner', true)}
                  style={navBtnStyle(activeView === 'attr_ordner')}
                >
                  <Folder className="w-[15.5px] h-[15.5px] shrink-0" />
                  <span>{t.navStoragePaths}</span>
                </button>
              </div>
            )}

            {settings.showShareLinksInSidebar && (
              <button
                type="button"
                onClick={() => { onNavigateView('share'); onCloseMobile(); }}
                className={navBtnClass(activeView === 'share')}
                style={navBtnStyle(activeView === 'share')}
                title={t.navShareLinks}
              >
                <Link2 className="w-[17px] h-[17px] shrink-0" />
                {!slim && <span>{t.navShareLinks}</span>}
                {badge(shareCount)}
              </button>
            )}

            {/* Tasks visible for both Petugas & Admin */}
            <button
              type="button"
              onClick={() => { onNavigateView('tasks'); onCloseMobile(); }}
              className={navBtnClass(activeView === 'tasks')}
              style={navBtnStyle(activeView === 'tasks')}
              title={t.navTasks}
            >
              <ListChecks className="w-[17px] h-[17px] shrink-0" />
              {!slim && <span>{t.navTasks}</span>}
              {badge(tasksCount)}
            </button>

            <button
              type="button"
              onClick={() => { onNavigateView('analytics'); onCloseMobile(); }}
              className={navBtnClass(activeView === 'analytics')}
              style={navBtnStyle(activeView === 'analytics')}
              title={t.navAnalytics}
            >
              <BarChart3 className="w-[17px] h-[17px] shrink-0" />
              {!slim && <span>{t.navAnalytics}</span>}
            </button>

            {isPimpinan && (
              <button
                type="button"
                onClick={() => { onNavigateView('dashboard'); onCloseMobile(); }}
                className={navBtnClass(activeView === 'dashboard')}
                style={navBtnStyle(activeView === 'dashboard')}
                title={t.navExecutiveDashboard}
              >
                <BarChart3 className="w-[17px] h-[17px] shrink-0" />
                {!slim && <span>{t.navExecutiveDashboard}</span>}
              </button>
            )}
          </div>
        </div>

        {/* ADMINISTRASI — Khusus Admin */}
        {isAdmin && (
          <div className="pt-4">
            {!slim && (
              <div className="px-3 pb-2 text-[10.5px] font-bold uppercase tracking-[0.75px]" style={{ color: 'var(--sidebar-muted)' }}>
                {t.navAdministration}
              </div>
            )}
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => { onNavigateView('users'); onCloseMobile(); }}
                className={navBtnClass(activeView === 'users')}
                style={navBtnStyle(activeView === 'users')}
                title={t.navUsers}
              >
                <Users className="w-[17px] h-[17px] shrink-0" />
                {!slim && <span>{t.navUsers}</span>}
              </button>

              <button
                type="button"
                onClick={() => { onNavigateView('audit'); onCloseMobile(); }}
                className={navBtnClass(activeView === 'audit')}
                style={navBtnStyle(activeView === 'audit')}
                title={t.navAuditLog}
              >
                <ShieldAlert className="w-[17px] h-[17px] shrink-0" />
                {!slim && <span>{t.navAuditLog}</span>}
              </button>

              <button
                type="button"
                onClick={() => { onNavigateView('trash'); onCloseMobile(); }}
                className={navBtnClass(activeView === 'trash')}
                style={navBtnStyle(activeView === 'trash')}
                title={t.navTrash}
              >
                <Trash2 className="w-[17px] h-[17px] shrink-0" />
                {!slim && <span>{t.navTrash}</span>}
                {badge(trashCount)}
              </button>

              <button
                type="button"
                onClick={() => { onOpenBackupModal?.(); onCloseMobile(); }}
                className={navBtnClass(false)}
                style={navBtnStyle(false)}
                title={t.navMonthlyBackup}
              >
                <Archive className="w-[17px] h-[17px] shrink-0" />
                {!slim && (
                  <>
                    <span>{t.navMonthlyBackup}</span>
                    {needsMonthlyBackup && (
                      <span className="ml-auto w-2 h-2 rounded-full bg-amber-400" title="Belum backup bulan ini" />
                    )}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => { onOpenLanModal(); onCloseMobile(); }}
                className={navBtnClass(false)}
                style={navBtnStyle(false)}
                title={t.navLanWifi}
              >
                <Wifi className="w-[17px] h-[17px] shrink-0" />
                {!slim && <span>{t.navLanWifi}</span>}
              </button>

              <button
                type="button"
                onClick={() => { onNavigateView('settings'); onCloseMobile(); }}
                className={navBtnClass(activeView === 'settings')}
                style={navBtnStyle(activeView === 'settings')}
                title={t.settings}
              >
                <Settings className="w-[17px] h-[17px] shrink-0" />
                {!slim && <span>{t.settings}</span>}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer collapse button */}
      <div
        className="border-t px-3 py-2.5 flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: 'var(--sidebar-border)' }}
      >
        {!slim && (
          <div className="text-[11px] leading-snug truncate" style={{ color: 'var(--sidebar-muted)' }}>
            SI-ARSIP v16
          </div>
        )}
        <button
          type="button"
          onClick={onToggleSlim}
          className="hidden lg:flex w-7 h-7 rounded-md items-center justify-center border border-white/10 hover:bg-white/10 transition-colors ml-auto"
          title={slim ? t.expandSidebar : t.collapseSidebar}
          style={{ color: 'var(--sidebar-text)' }}
        >
          {slim ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block fixed top-[58px] left-0 bottom-0 z-30">{navBody}</aside>
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/55" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{navBody}</div>
        </div>
      )}
    </>
  );
};