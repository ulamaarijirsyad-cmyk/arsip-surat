import React, { useState } from 'react';
import { Tag, Users, Hash, Folder, Plus, Trash2, Pencil, FileText } from 'lucide-react';
import { SuratItem } from '../types';
import { TagItem } from '../lib/paperless';

export type AttributeTab = 'label' | 'koresponden' | 'jenis' | 'ordner';

interface AttributesViewProps {
  activeTab: AttributeTab;
  onChangeTab: (tab: AttributeTab) => void;
  items: SuratItem[];
  tags: TagItem[];
  suratTagMap: Record<string, string[]>;
  isAdmin: boolean;
  onAddTag: (tag: Omit<TagItem, 'id'>) => void;
  onDeleteTag: (id: string) => void;
  onFilterDocs: (filter: { q?: string; kategori?: string; tagId?: string }) => void;
}

export const AttributesView: React.FC<AttributesViewProps> = ({
  activeTab,
  onChangeTab,
  items,
  tags,
  suratTagMap,
  isAdmin,
  onAddTag,
  onDeleteTag,
  onFilterDocs,
}) => {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#0284c7');
  const [newMatch, setNewMatch] = useState<'Otomatis' | 'Tidak ada'>('Otomatis');

  const titles: Record<AttributeTab, string> = {
    label: 'Label',
    koresponden: 'Koresponden',
    jenis: 'Jenis Surat',
    ordner: 'Lokasi Ordner',
  };

  const countForTag = (tag: TagItem) =>
    items.filter((s) => {
      const assigned = suratTagMap[`${s.jenis}-${s.id}`] || [];
      if (assigned.includes(tag.id)) return true;
      if (tag.pencocokan === 'Otomatis') {
        if (tag.nama === 'Disposisi' && s.jenis === 'masuk' && s.statusDisposisi !== 'Selesai Ditindaklanjuti') return true;
        if (tag.nama === 'Penting' && (s.sifatSurat === 'Penting' || s.sifatSurat === 'Segera')) return true;
        if (tag.nama === s.kategori) return true;
      }
      return false;
    }).length;

  const korespondenMap = new Map<string, number>();
  items.forEach((s) => {
    const key = (s.jenis === 'masuk' ? s.asalPengirim : s.tujuanSurat) || '';
    if (key) korespondenMap.set(key, (korespondenMap.get(key) || 0) + 1);
  });

  const ordnerMap = new Map<string, number>();
  items.forEach((s) => {
    const key = s.lokasiFisikBuku || 'Belum ditentukan';
    ordnerMap.set(key, (ordnerMap.get(key) || 0) + 1);
  });

  const q = query.trim().toLowerCase();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">{titles[activeTab]}</h1>
        <div className="flex items-center gap-2">
          {activeTab === 'label' && (
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="h-[38px] px-3.5 rounded-md border border-brand text-brand text-[13.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-brand-soft transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Buat</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1">
        {([
          ['label', 'Label', Tag],
          ['koresponden', 'Koresponden', Users],
          ['jenis', 'Jenis Surat', Hash],
          ['ordner', 'Lokasi Ordner', Folder],
        ] as const).map(([key, label, Icon]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setQuery('');
                onChangeTab(key);
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-[13.5px] font-medium transition-colors ${
                active ? 'bg-brand-soft text-brand font-semibold' : 'hover:bg-black/5'
              }`}
              style={!active ? { color: 'var(--text-muted)' } : undefined}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {creating && activeTab === 'label' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            onAddTag({ nama: newName.trim(), warna: newColor, pencocokan: newMatch });
            setNewName('');
            setCreating(false);
          }}
          className="rounded-lg border p-4 flex flex-wrap items-end gap-3"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              Nama Label
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Mendesak"
              className="w-full h-[38px] px-3 rounded-md border text-sm outline-none focus:border-brand"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              Warna
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-10 h-[38px] rounded border p-0.5 cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              />
              <span className="text-xs font-mono px-2 py-1 rounded text-white" style={{ backgroundColor: newColor }}>
                {newColor}
              </span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              Pencocokan
            </label>
            <select
              value={newMatch}
              onChange={(e) => setNewMatch(e.target.value as 'Otomatis' | 'Tidak ada')}
              className="h-[38px] px-3 rounded-md border text-sm outline-none"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              <option value="Otomatis">Otomatis</option>
              <option value="Tidak ada">Tidak ada</option>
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
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="h-[38px] px-3 rounded-md border text-sm"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
          Filter berdasarkan:
        </span>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nama"
          className="flex-1 min-w-[220px] h-[38px] px-3 rounded-md border text-sm outline-none focus:border-brand"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
        />
      </div>

      {/* Table */}
      <div
        className="rounded-lg border overflow-hidden shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[14px]">
            <thead>
              <tr style={{ backgroundColor: 'var(--surface-2)', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                <th className="py-3 px-4 font-semibold text-[13px]">Nama</th>
                {activeTab === 'label' && <th className="py-3 px-4 font-semibold text-[13px]">Pencocokan</th>}
                <th className="py-3 px-4 font-semibold text-[13px]">Jumlah dokumen</th>
                {activeTab === 'label' && <th className="py-3 px-4 font-semibold text-[13px]">Warna</th>}
                <th className="py-3 px-4 font-semibold text-[13px] w-[260px]">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {activeTab === 'label' &&
                tags
                  .filter((t) => !q || t.nama.toLowerCase().includes(q))
                  .map((t) => {
                    const cnt = countForTag(t);
                    return (
                      <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }} className="hover:bg-black/3">
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => onFilterDocs({ tagId: t.id })}
                            className="font-semibold text-brand hover:underline"
                          >
                            {t.nama}
                          </button>
                        </td>
                        <td className="py-3.5 px-4">{t.pencocokan}</td>
                        <td className="py-3.5 px-4">{cnt}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className="inline-block px-2 py-0.5 rounded font-mono text-xs font-bold text-white"
                            style={{ backgroundColor: t.warna }}
                          >
                            {t.warna}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            {isAdmin && (
                              <div className="inline-flex rounded-md border overflow-hidden" style={{ borderColor: 'var(--border-strong)' }}>
                                <button
                                  type="button"
                                  onClick={() => onFilterDocs({ tagId: t.id })}
                                  className="px-2.5 py-1 text-xs inline-flex items-center gap-1 hover:bg-black/5 border-r"
                                  style={{ borderColor: 'var(--border)' }}
                                >
                                  <Pencil className="w-3 h-3" /> Sunting
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTag(t.id)}
                                  className="px-2.5 py-1 text-xs text-rose-600 inline-flex items-center gap-1 hover:bg-rose-500/10"
                                >
                                  <Trash2 className="w-3 h-3" /> Hapus
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => onFilterDocs({ tagId: t.id })}
                              className="px-2.5 py-1 text-xs rounded-md border inline-flex items-center gap-1.5 hover:bg-black/5"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              <FileText className="w-3 h-3" />
                              Dokumen
                              <span className="px-1.5 rounded bg-black/8 font-semibold">{cnt}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

              {activeTab === 'koresponden' &&
                Array.from(korespondenMap.entries())
                  .filter(([name]) => !q || name.toLowerCase().includes(q))
                  .map(([name, cnt]) => (
                    <tr key={name} style={{ borderBottom: '1px solid var(--border)' }} className="hover:bg-black/3">
                      <td className="py-3.5 px-4 font-semibold text-brand">{name}</td>
                      <td className="py-3.5 px-4">{cnt}</td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onFilterDocs({ q: name })}
                          className="px-2.5 py-1 text-xs rounded-md border inline-flex items-center gap-1.5 hover:bg-black/5"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          <FileText className="w-3 h-3" /> Dokumen <span className="px-1.5 rounded bg-black/8 font-semibold">{cnt}</span>
                        </button>
                      </td>
                    </tr>
                  ))}

              {activeTab === 'jenis' &&
                (['Surat Masuk', 'Surat Keluar'] as const)
                  .filter((name) => !q || name.toLowerCase().includes(q))
                  .map((name) => {
                    const cnt = items.filter((s) => (name === 'Surat Masuk' ? s.jenis === 'masuk' : s.jenis === 'keluar')).length;
                    return (
                      <tr key={name} style={{ borderBottom: '1px solid var(--border)' }} className="hover:bg-black/3">
                        <td className="py-3.5 px-4 font-semibold text-brand">{name}</td>
                        <td className="py-3.5 px-4">{cnt}</td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => onFilterDocs({})}
                            className="px-2.5 py-1 text-xs rounded-md border inline-flex items-center gap-1.5 hover:bg-black/5"
                            style={{ borderColor: 'var(--border-strong)' }}
                          >
                            <FileText className="w-3 h-3" /> Dokumen <span className="px-1.5 rounded bg-black/8 font-semibold">{cnt}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}

              {activeTab === 'ordner' &&
                Array.from(ordnerMap.entries())
                  .filter(([name]) => !q || name.toLowerCase().includes(q))
                  .map(([name, cnt]) => (
                    <tr key={name} style={{ borderBottom: '1px solid var(--border)' }} className="hover:bg-black/3">
                      <td className="py-3.5 px-4 font-semibold text-brand">{name}</td>
                      <td className="py-3.5 px-4">{cnt}</td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onFilterDocs({ q: name === 'Belum ditentukan' ? '' : name })}
                          className="px-2.5 py-1 text-xs rounded-md border inline-flex items-center gap-1.5 hover:bg-black/5"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          <FileText className="w-3 h-3" /> Dokumen <span className="px-1.5 rounded bg-black/8 font-semibold">{cnt}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
