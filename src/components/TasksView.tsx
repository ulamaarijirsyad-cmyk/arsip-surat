import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { TaskLogItem } from '../lib/paperless';

interface TasksViewProps {
  tasks: TaskLogItem[];
  isAdmin: boolean;
  currentUsername: string;
  autoRefresh: boolean;
  onToggleAutoRefresh: (next: boolean) => void;
  onDismissOne: (id: string) => void;
  onDismissAll: () => void;
}

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  isAdmin,
  currentUsername,
  autoRefresh,
  onToggleAutoRefresh,
  onDismissOne,
  onDismissAll,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'failed' | 'in_progress' | 'done'>('all');
  const [typeFilter, setTypeFilter] = useState('');
  const [query, setQuery] = useState('');

  const scoped = isAdmin
    ? tasks
    : tasks.filter((t) => t.ownerUsername === currentUsername || t.sumber === 'Sistem');

  const counts = {
    failed: scoped.filter((t) => t.status === 'failed').length,
    in_progress: scoped.filter((t) => t.status === 'in_progress').length,
    done: scoped.filter((t) => t.status === 'done').length,
  };

  const rows = scoped.filter((t) => {
    const okStatus = statusFilter === 'all' || t.status === statusFilter;
    const okType = !typeFilter || t.tipe === typeFilter;
    const okQ = !query.trim() || t.nama.toLowerCase().includes(query.trim().toLowerCase());
    return okStatus && okType && okQ;
  });

  const groupLabel =
    statusFilter === 'failed'
      ? 'Needs attention'
      : statusFilter === 'in_progress'
        ? 'In progress'
        : statusFilter === 'done'
          ? 'Recently completed'
          : 'Semua tugas';

  const fmtTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)} ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">Tasks</h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => rows.forEach((r) => onDismissOne(r.id))}
            className="h-[38px] px-3.5 rounded-md border text-[13.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 hover:bg-black/5 transition-colors"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
          >
            <Check className="w-4 h-4" /> Dismiss visible
          </button>
          {isAdmin && (
            <button
              type="button"
              disabled={scoped.length === 0}
              onClick={onDismissAll}
              className="h-[38px] px-3.5 rounded-md border text-[13.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 hover:bg-black/5 transition-colors"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              <Check className="w-4 h-4" /> Dismiss all
            </button>
          )}
          <label className="inline-flex items-center gap-2 text-[13.5px] ml-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => onToggleAutoRefresh(e.target.checked)}
              className="w-4 h-4 accent-emerald-700"
            />
            <span>Muat ulang otomatis</span>
          </label>
        </div>
      </div>

      {/* Filter segmented bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="inline-flex rounded-md border border-brand overflow-hidden">
          {([
            ['all', 'Semua', 0],
            ['failed', 'Needs attention', counts.failed],
            ['in_progress', 'In progress', counts.in_progress],
            ['done', 'Recently completed', counts.done],
          ] as const).map(([key, label, cnt], idx) => {
            const active = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`h-[38px] px-3.5 text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                  idx < 3 ? 'border-r border-brand' : ''
                } ${active ? 'text-white font-semibold' : 'text-brand hover:bg-brand-soft'}`}
                style={{ backgroundColor: active ? 'var(--brand)' : 'var(--surface)' }}
              >
                <span>{label}</span>
                {cnt > 0 && (
                  <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${active ? 'bg-white/25 text-white' : 'bg-black/8'}`}>
                    {cnt}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <span className="text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
          Saring berdasarkan:
        </span>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-[38px] px-3 rounded-md border text-[13.5px] outline-none"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
        >
          <option value="">Semua tipe</option>
          <option value="OCR & Indeks">OCR & Indeks</option>
          <option value="Arsip PDF">Arsip PDF</option>
          <option value="Ekspor">Ekspor</option>
        </select>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama berkas..."
          className="flex-1 min-w-[200px] h-[38px] px-3 rounded-md border text-[13.5px] outline-none focus:border-brand"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
        />
      </div>

      <div>
        <div className="text-[19px] font-semibold">{groupLabel}</div>
        <div className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
          {rows.length} dari {scoped.length} tasks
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
                <th className="py-3 px-4 font-semibold text-[13px]">Nama</th>
                <th className="py-3 px-4 font-semibold text-[13px]">Dibuat</th>
                <th className="py-3 px-4 font-semibold text-[13px]">Hasil</th>
                <th className="py-3 px-4 font-semibold text-[13px] w-[140px]">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-10 text-center italic" style={{ color: 'var(--text-muted)' }}>
                    No tasks match the current filters.
                  </td>
                </tr>
              ) : (
                rows.map((t) => {
                  const badgeCls =
                    t.status === 'done'
                      ? 'bg-emerald-500/15 text-emerald-700'
                      : t.status === 'failed'
                        ? 'bg-rose-500/15 text-rose-700'
                        : 'bg-blue-500/15 text-blue-700';
                  const badgeLbl =
                    t.status === 'done' ? 'Selesai' : t.status === 'failed' ? 'Perlu Perhatian' : 'Diproses';
                  return (
                    <tr key={t.id} style={{ borderBottom: '1px solid var(--border)' }} className="hover:bg-black/3">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold">{t.nama}</div>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {t.sumber} · {t.tipe}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">{fmtTime(t.createdAt)}</td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeCls}`}>
                          {badgeLbl}
                        </span>
                        <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                          {t.keterangan}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onDismissOne(t.id)}
                          className="px-3 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 hover:bg-black/5"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          <Check className="w-3.5 h-3.5" /> Abaikan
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
    </div>
  );
};
