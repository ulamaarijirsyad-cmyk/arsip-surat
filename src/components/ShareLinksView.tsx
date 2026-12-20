import React, { useState } from 'react';
import { Plus, Copy, Trash2, Check } from 'lucide-react';
import { SuratItem } from '../types';
import { ShareLinkItem } from '../lib/paperless';

interface ShareLinksViewProps {
  links: ShareLinkItem[];
  items: SuratItem[];
  onCreate: (item: Omit<ShareLinkItem, 'id' | 'slug' | 'createdAt' | 'hits'>) => void;
  onRevoke: (id: string) => void;
}

export const ShareLinksView: React.FC<ShareLinksViewProps> = ({
  links,
  items,
  onCreate,
  onRevoke,
}) => {
  const [creating, setCreating] = useState(false);
  const [suratKey, setSuratKey] = useState('');
  const [expiry, setExpiry] = useState<'7 hari' | '30 hari' | 'Permanen'>('7 hari');
  const [akses, setAkses] = useState<'Hanya Lihat' | 'Lihat & Unduh'>('Hanya Lihat');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = items.find((s) => `${s.jenis}-${s.id}` === suratKey) || items[0];
    if (!chosen) return;
    onCreate({
      suratKey: `${chosen.jenis}-${chosen.id}`,
      label: `${chosen.nomorSurat} — ${chosen.perihal}`,
      expiry,
      akses,
    });
    setCreating(false);
  };

  const handleCopy = (link: ShareLinkItem) => {
    const url = `${window.location.origin}/?open=${link.suratKey}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(link.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">Share Links</h1>
        <button
          type="button"
          onClick={() => {
            if (!suratKey && items[0]) setSuratKey(`${items[0].jenis}-${items[0].id}`);
            setCreating((v) => !v);
          }}
          className="h-[38px] px-4 rounded-md text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5"
          style={{ backgroundColor: 'var(--brand)' }}
        >
          <Plus className="w-4 h-4" /> Buat Tautan
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border p-4 grid grid-cols-1 md:grid-cols-[1fr_160px_180px_auto] gap-3 items-end"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              Pilih Dokumen
            </label>
            <select
              value={suratKey}
              onChange={(e) => setSuratKey(e.target.value)}
              className="w-full h-[38px] px-3 rounded-md border text-sm outline-none"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              {items.map((s) => (
                <option key={`${s.jenis}-${s.id}`} value={`${s.jenis}-${s.id}`}>
                  {s.nomorSurat} — {s.perihal}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              Masa Berlaku
            </label>
            <select
              value={expiry}
              onChange={(e) => setExpiry(e.target.value as ShareLinkItem['expiry'])}
              className="w-full h-[38px] px-3 rounded-md border text-sm outline-none"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              <option value="7 hari">7 hari</option>
              <option value="30 hari">30 hari</option>
              <option value="Permanen">Permanen</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              Akses
            </label>
            <select
              value={akses}
              onChange={(e) => setAkses(e.target.value as ShareLinkItem['akses'])}
              className="w-full h-[38px] px-3 rounded-md border text-sm outline-none"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              <option value="Hanya Lihat">Hanya Lihat</option>
              <option value="Lihat & Unduh">Lihat & Unduh</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="h-[38px] px-4 rounded-md text-white text-sm font-semibold"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              Simpan
            </button>
          </div>
        </form>
      )}

      <div
        className="rounded-lg border overflow-hidden shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[14px]">
            <thead>
              <tr style={{ backgroundColor: 'var(--surface-2)', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                <th className="py-3 px-4 font-semibold text-[13px]">Dokumen</th>
                <th className="py-3 px-4 font-semibold text-[13px]">Masa Berlaku</th>
                <th className="py-3 px-4 font-semibold text-[13px]">Akses</th>
                <th className="py-3 px-4 font-semibold text-[13px] w-[190px] text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {links.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-10 text-center italic" style={{ color: 'var(--text-muted)' }}>
                    Belum ada tautan berbagi aktif.
                  </td>
                </tr>
              ) : (
                links.map((l) => (
                  <tr key={l.id} style={{ borderBottom: '1px solid var(--border)' }} className="hover:bg-black/3">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-brand">{l.label}</div>
                      <div className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                        {window.location.origin}/?open={l.suratKey}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">{l.expiry}</td>
                    <td className="py-3.5 px-4">{l.akses}</td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopy(l)}
                        className="px-2.5 py-1 text-xs rounded-md border inline-flex items-center gap-1 hover:bg-black/5 mr-1.5"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        {copiedId === l.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        {copiedId === l.id ? 'Disalin' : 'Salin'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRevoke(l.id)}
                        className="px-2.5 py-1 text-xs rounded-md border border-rose-400 text-rose-600 inline-flex items-center gap-1 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3 h-3" /> Cabut
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
