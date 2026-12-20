import React, { useState } from 'react';
import { RotateCcw, Shuffle } from 'lucide-react';
import { AppSettings, DEFAULT_SETTINGS, THEME_PRESETS } from '../lib/paperless';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdate: (next: AppSettings) => void;
  onSaved: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onUpdate, onSaved }) => {
  const [tab, setTab] = useState<'umum' | 'dokumen' | 'akses' | 'notifikasi'>('umum');
  const [hexDraft, setHexDraft] = useState(settings.brandColor);

  const setColor = (hex: string) => {
    setHexDraft(hex);
    onUpdate({ ...settings, brandColor: hex });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">Pengaturan</h1>
      </div>

      {/* 4 tabs */}
      <div className="flex gap-1 border-b" style={{ borderColor: 'var(--border)' }}>
        {([
          ['umum', 'Umum'],
          ['dokumen', 'Dokumen'],
          ['akses', 'Akses'],
          ['notifikasi', 'Notifikasi'],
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
            <h2 className="text-[16px] font-bold">Tampilan</h2>

            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px] pt-1" style={{ color: 'var(--text-muted)' }}>
                Format tanggal
              </div>
              <div className="space-y-2 text-[13.8px]">
                {([
                  ['short', 'Pendek: 20/12/26'],
                  ['medium', 'Sedang: 20 Des 2026'],
                  ['long', 'Panjang: 20 Desember 2026'],
                ] as const).map(([val, label]) => (
                  <label key={val} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="dateFormat"
                      checked={settings.dateFormat === val}
                      onChange={() => onUpdate({ ...settings, dateFormat: val })}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
                Bilah samping
              </div>
              <div className="space-y-2 text-[13.8px]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.slimSidebar}
                    onChange={(e) => onUpdate({ ...settings, slimSidebar: e.target.checked })}
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>Gunakan bilah samping ramping (ikon saja)</span>
                </label>
                <div className="text-xs pt-1" style={{ color: 'var(--text-muted)' }}>
                  Menu yang ditampilkan:
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showSavedViewsInSidebar}
                    onChange={(e) => onUpdate({ ...settings, showSavedViewsInSidebar: e.target.checked })}
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>Tampilan Tersimpan</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showShareLinksInSidebar}
                    onChange={(e) => onUpdate({ ...settings, showShareLinksInSidebar: e.target.checked })}
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>Share Links</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
                Mode tampilan
              </div>
              <label className="flex items-center gap-2 text-[13.8px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.darkMode}
                  onChange={(e) => onUpdate({ ...settings, darkMode: e.target.checked })}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Aktifkan mode gelap</span>
              </label>
            </div>

            <div className="grid grid-cols-[155px_minmax(0,1fr)] gap-3 items-start">
              <div className="text-[13.5px] pt-1.5" style={{ color: 'var(--text-muted)' }}>
                Warna Tema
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
                    <Shuffle className="w-3.5 h-3.5" /> Acak
                  </button>
                  <button
                    type="button"
                    onClick={() => setColor(DEFAULT_SETTINGS.brandColor)}
                    className="h-[38px] px-3 rounded-md border text-sm inline-flex items-center gap-1.5 hover:bg-black/5"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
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
            <h2 className="text-[16px] font-bold">Antrean & Pemrosesan</h2>
            <label className="flex items-center gap-2 text-[13.8px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoRefreshTasks}
                onChange={(e) => onUpdate({ ...settings, autoRefreshTasks: e.target.checked })}
                className="w-4 h-4 accent-emerald-700"
              />
              <span>Aktifkan muat ulang otomatis pada halaman Tasks</span>
            </label>
            <label className="flex items-center gap-2 text-[13.8px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enableOcrOnUpload}
                onChange={(e) => onUpdate({ ...settings, enableOcrOnUpload: e.target.checked })}
                className="w-4 h-4 accent-emerald-700"
              />
              <span>Catat hasil pembacaan OCR otomatis ke halaman Tasks</span>
            </label>
          </div>
        </div>
      )}

      {tab === 'dokumen' && (
        <div
          className="rounded-lg border p-5 max-w-2xl space-y-3 text-[14px]"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="font-bold text-[16px]">Pengarsipan & OCR</h2>
          <p style={{ color: 'var(--text-muted)' }}>
            Ekstraksi teks PDF (*text-layer*) dan pemindaian gambar JPG/PNG menggunakan Tesseract OCR aktif pada form Pencatatan Surat Masuk dan Surat Keluar.
          </p>
          <p style={{ color: 'var(--text-muted)' }}>
            Label QR Ordner menggunakan standar ISO/IEC 18004 dan tetap dilindungi autentikasi login saat dipindai.
          </p>
        </div>
      )}

      {tab === 'akses' && (
        <div
          className="rounded-lg border p-5 max-w-2xl space-y-3 text-[14px]"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="font-bold text-[16px]">Hak Akses Peran</h2>
          <ul className="list-disc pl-5 space-y-1.5" style={{ color: 'var(--text-muted)' }}>
            <li>
              <strong>Petugas & Admin:</strong> Dasbor, Dokumen, Tampilan Disimpan, Atribut (Label, Koresponden, Jenis Surat, Lokasi Ordner), Share Links, Tasks, dan Analitik.
            </li>
            <li>
              <strong>Khusus Admin:</strong> Kelola Pengguna, Audit Log, Sampah, Backup Bulanan, Akses WiFi (LAN), Ekspor Excel, Cetak Buku Agenda, Label QR, dan Pengaturan Sistem.
            </li>
          </ul>
        </div>
      )}

      {tab === 'notifikasi' && (
        <div
          className="rounded-lg border p-5 max-w-2xl space-y-3 text-[14px]"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="font-bold text-[16px]">Notifikasi Sistem</h2>
          <p style={{ color: 'var(--text-muted)' }}>
            Lonceng di header menampilkan indikator otomatis apabila terdapat surat masuk yang masih menunggu disposisi.
          </p>
          <p style={{ color: 'var(--text-muted)' }}>
            Pengingat backup bulanan tampil pada menu Backup Bulanan (khusus Admin) hingga ekspor arsip bulan berjalan selesai dilakukan.
          </p>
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
          Reset Default
        </button>
        <button
          type="button"
          onClick={onSaved}
          className="h-[38px] px-5 rounded-md text-white text-[13.5px] font-semibold"
          style={{ backgroundColor: 'var(--brand)' }}
        >
          Simpan
        </button>
      </div>
    </div>
  );
};
