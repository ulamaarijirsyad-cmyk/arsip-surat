import React, { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { TrashRecord } from '../lib/paperless';

interface TrashViewProps {
  items: TrashRecord[];
  onRestore: (ids: string[]) => void;
  onDeletePermanent: (ids: string[]) => void;
  onEmptyTrash: () => void;
}

export const TrashView: React.FC<TrashViewProps> = ({
  items,
  onRestore,
  onDeletePermanent,
  onEmptyTrash,
}) => {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = (checked: boolean) => {
    setSelected(checked ? new Set(items.map((i) => i.id)) : new Set());
  };

  const daysLeft = (deletedAt: string) => {
    const ms = Date.now() - new Date(deletedAt).getTime();
    const used = Math.floor(ms / (1000 * 60 * 60 * 24));
    return Math.max(0, 30 - used);
  };

  const selectedArr = Array.from(selected);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">Sampah</h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={selected.size === 0}
            onClick={() => {
              onRestore(selectedArr);
              setSelected(new Set());
            }}
            className="h-[38px] px-3.5 rounded-md border border-brand text-brand text-[13.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 hover:bg-brand-soft"
          >
            <RotateCcw className="w-4 h-4" /> Pulihkan yang dipilih
          </button>
          <button
            type="button"
            disabled={selected.size === 0}
            onClick={() => {
              onDeletePermanent(selectedArr);
              setSelected(new Set());
            }}
            className="h-[38px] px-3.5 rounded-md border border-rose-400 text-rose-600 text-[13.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 hover:bg-rose-500/10"
          >
            <Trash2 className="w-4 h-4" /> Hapus yang dipilih
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => {
              onEmptyTrash();
              setSelected(new Set());
            }}
            className="h-[38px] px-3.5 rounded-md border border-rose-400 text-rose-600 text-[13.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 hover:bg-rose-500/10"
          >
            <Trash2 className="w-4 h-4" /> Kosongkan Sampah
          </button>
        </div>
      </div>

      <div
        className="rounded-lg border overflow-hidden shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[14px]">
            <thead>
              <tr style={{ backgroundColor: 'var(--surface-2)', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={items.length > 0 && selected.size === items.length}
                    onChange={(e) => toggleAll(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                </th>
                <th className="py-3 px-4 font-semibold text-[13px]">Nama</th>
                <th className="py-3 px-4 font-semibold text-[13px]">Tersisa</th>
                <th className="py-3 px-4 font-semibold text-[13px] w-[200px] text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-10 text-center italic" style={{ color: 'var(--text-muted)' }}>
                    0 total dokumen dalam tempat sampah
                  </td>
                </tr>
              ) : (
                items.map((t) => {
                  const left = daysLeft(t.deletedAt);
                  return (
                    <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }} className="hover:bg-black/3">
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={selected.has(t.id)}
                          onChange={() => toggleOne(t.id)}
                          className="w-4 h-4 accent-emerald-700"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold">{t.perihal}</div>
                        <div className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                          {t.nomorSurat} · {t.jenis === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'} · {t.instansi}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${left <= 7 ? 'bg-amber-500/15 text-amber-700' : 'bg-blue-500/15 text-blue-700'}`}>
                          {left} hari
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onRestore([t.id])}
                          className="px-2.5 py-1 text-xs rounded-md border border-brand text-brand hover:bg-brand-soft mr-1.5"
                        >
                          Pulihkan
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePermanent([t.id])}
                          className="px-2.5 py-1 text-xs rounded-md border border-rose-400 text-rose-600 hover:bg-rose-500/10"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
        {items.length} total dokumen dalam tempat sampah
      </div>
    </div>
  );
};
