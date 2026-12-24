import React, { useState } from 'react';
import { Globe, RotateCcw, Shuffle } from 'lucide-react';
import { AppLanguage, AppSettings, DEFAULT_SETTINGS, THEME_PRESETS } from '../lib/paperless';
import { getUiCopy } from '../lib/i18n';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdate: (next: AppSettings) => void;
  onSaved: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onUpdate, onSaved }) => {
  const [tab, setTab] = useState<'umum' | 'dokumen' | 'akses' | 'notifikasi'>('umum');
  const [hexDraft, setHexDraft] = useState(settings.brandColor);
  const t = getUiCopy(settings.language);

  const setColor = (hex: string) => {
    setHexDraft(hex);
    onUpdate({ ...settings, brandColor: hex });
  };

  const setLanguage = (lang: AppLanguage) => {
    onUpdate({ ...settings, language: lang });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">{t.settingsTitle}</h1>
      </div>

      {/* 4 tabs */}
      <div className="flex gap-1 border-b" style={{ borderColor: 'var(--border)' }}>
        {([
          ['umum', t.tabGeneral],
          ['dokumen', t.tabDocuments],
          ['akses', t.tabAccess],
          ['notifikasi', t.tabNotifications],
        ] as const).map(([key, label]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-4 py-2.5 text-[14px] font-medium rounded-t-md border -mb-px transition-colors ${
                active ? 'font-semibold' : 'border-transparent hover:opacity-80'
              }`}
              style={
                active
                  ? {
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      borderBottomColor: 'var(--surface)',
                      color: 'var(--text)',
                    }
                  : { color: 'var(--text-muted)' }
              }
            >
              {label}
            </button>
          );
        })}
      </div>

      {tab === 'umum' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-5">
            <h2 className="text-[16px] font-bold">{t.sectionAppearance}</h2>

            {/* Language Selector */}
            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px] pt-1.5 inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>{t.languageLabel}</span>
              </div>
              <div className="space-y-1.5">
                <div className="inline-flex flex-wrap gap-2">
                  {([
                    ['id', 'Bahasa Indonesia (ID)'],
                    ['en', 'English (EN)'],
                  ] as const).map(([code, label]) => {
                    const active = (settings.language || 'id') === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setLanguage(code)}
                        className="h-[38px] px-3.5 rounded-md border text-[13.5px] font-medium transition-colors"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--brand-soft)',
                                borderColor: 'var(--brand)',
                                color: 'var(--brand-text)',
                                fontWeight: 600,
                              }
                            : {
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--border-strong)',
                                color: 'var(--text)',
                              }
                        }
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {t.languageHint}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px] pt-1" style={{ color: 'var(--text-muted)' }}>
                {t.dateFormatLabel}
              </div>
              <div className="space-y-2 text-[13.8px]">
                {([
                  ['short', t.dateShort],
                  ['medium', t.dateMedium],
                  ['long', t.dateLong],
                ] as const).map(([val, label]) => (
                  <label key={val} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="dateFormat"
                      checked={settings.dateFormat === val}
                      onChange={() => onUpdate({ ...settings, dateFormat: val })}
                      className="w-4 h-4 accent-sky-600"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
                {t.sidebarLabel}
              </div>
              <div className="space-y-2 text-[13.8px]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.slimSidebar}
                    onChange={(e) => onUpdate({ ...settings, slimSidebar: e.target.checked })}
                    className="w-4 h-4 accent-sky-600"
                  />
                  <span>{t.slimSidebarLabel}</span>
                </label>
                <div className="text-xs pt-1" style={{ color: 'var(--text-muted)' }}>
                  {t.visibleMenus}
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showSavedViewsInSidebar}
                    onChange={(e) => onUpdate({ ...settings, showSavedViewsInSidebar: e.target.checked })}
                    className="w-4 h-4 accent-sky-600"
                  />
                  <span>{t.navSavedViews}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showShareLinksInSidebar}
                    onChange={(e) => onUpdate({ ...settings, showShareLinksInSidebar: e.target.checked })}
                    className="w-4 h-4 accent-sky-600"
                  />
                  <span>{t.navShareLinks}</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
                {t.displayModeLabel}
              </div>
              <label className="flex items-center gap-2 text-[13.8px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.darkMode}
                  onChange={(e) => onUpdate({ ...settings, darkMode: e.target.checked })}
                  className="w-4 h-4 accent-sky-600"
                />
                <span>{t.enableDarkMode}</span>
              </label>
            </div>

            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px] pt-1.5" style={{ color: 'var(--text-muted)' }}>
                {t.themeColorLabel}
              </div>
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={settings.brandColor}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-10 h-[38px] rounded border p-0.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                  />
                  <input
                    type="text"
                    value={hexDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHexDraft(val);
                      if (/^#[0-9a-f]{6}$/i.test(val)) {
                        onUpdate({ ...settings, brandColor: val });
                      }
                    }}
                    className="w-28 h-[38px] px-2.5 rounded-md border font-mono text-sm outline-none focus:border-brand"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = THEME_PRESETS[Math.floor(Math.random() * THEME_PRESETS.length)];
                      setColor(next);
                    }}
                    className="h-[38px] px-3 rounded-md border text-sm inline-flex items-center gap-1.5 hover:bg-black/5"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <Shuffle className="w-3.5 h-3.5" /> {t.random}
                  </button>
                  <button
                    type="button"
                    onClick={() => setColor(DEFAULT_SETTINGS.brandColor)}
                    className="h-[38px] px-3 rounded-md border text-sm inline-flex items-center gap-1.5 hover:bg-black/5"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> {t.reset}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setColor(preset)}
                      title={preset}
                      className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                        settings.brandColor.toLowerCase() === preset ? 'border-slate-900 scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: preset }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <h2 className="text-[16px] font-bold">{t.sectionQueue}</h2>
            <label className="flex items-center gap-2 text-[13.8px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoRefreshTasks}
                onChange={(e) => onUpdate({ ...settings, autoRefreshTasks: e.target.checked })}
                className="w-4 h-4 accent-sky-600"
              />
              <span>{t.autoRefreshTasksLabel}</span>
            </label>
            <label className="flex items-center gap-2 text-[13.8px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enableOcrOnUpload}
                onChange={(e) => onUpdate({ ...settings, enableOcrOnUpload: e.target.checked })}
                className="w-4 h-4 accent-sky-600"
              />
              <span>{t.logOcrTasksLabel}</span>
            </label>
          </div>
        </div>
      )}

      {tab === 'dokumen' && (
        <div
          className="rounded-lg border p-5 max-w-2xl space-y-3 text-[14px]"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="font-bold text-[16px]">{t.docTabHeading}</h2>
          <p style={{ color: 'var(--text-muted)' }}>{t.docTabP1}</p>
          <p style={{ color: 'var(--text-muted)' }}>{t.docTabP2}</p>
        </div>
      )}

      {tab === 'akses' && (
        <div
          className="rounded-lg border p-5 max-w-2xl space-y-3 text-[14px]"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="font-bold text-[16px]">{t.accessTabHeading}</h2>
          <ul className="list-disc pl-5 space-y-1.5" style={{ color: 'var(--text-muted)' }}>
            <li>
              <strong>{t.accessStaffLabel}</strong> {t.accessStaffDesc}
            </li>
            <li>
              <strong>{t.accessAdminLabel}</strong> {t.accessAdminDesc}
            </li>
          </ul>
        </div>
      )}

      {tab === 'notifikasi' && (
        <div
          className="rounded-lg border p-5 max-w-2xl space-y-3 text-[14px]"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="font-bold text-[16px]">{t.notifTabHeading}</h2>
          <p style={{ color: 'var(--text-muted)' }}>{t.notifTabP1}</p>
          <p style={{ color: 'var(--text-muted)' }}>{t.notifTabP2}</p>
        </div>
      )}

      <div className="pt-4 border-t flex items-center gap-2" style={{ borderColor: 'var(--border)' }}>
        <button
          type="button"
          onClick={() => {
            onUpdate(DEFAULT_SETTINGS);
            setHexDraft(DEFAULT_SETTINGS.brandColor);
          }}
          className="h-[38px] px-4 rounded-md border text-[13.5px] font-medium hover:bg-black/5"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          {t.resetDefault}
        </button>
        <button
          type="button"
          onClick={onSaved}
          className="h-[38px] px-5 rounded-md text-white text-[13.5px] font-semibold"
          style={{ backgroundColor: 'var(--brand)' }}
        >
          {t.save}
        </button>
      </div>
    </div>
  );
};
