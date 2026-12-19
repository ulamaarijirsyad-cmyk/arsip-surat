import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';

interface ManagedUser {
  id: number;
  username: string;
  full_name: string;
  role: 'admin' | 'petugas' | 'pimpinan';
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

interface UserManagementViewProps {
  currentUserId: number;
  onSessionExpired: () => void;
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  currentUserId,
  onSessionExpired,
}) => {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form tambah user
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'petugas' | 'pimpinan' | 'admin'>('petugas');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [formMsg, setFormMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ data: ManagedUser[] }>('/users');
      setUsers(res.data);
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        onSessionExpired();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setFormMsg(null);
    try {
      const res = await apiFetch<{ data: ManagedUser }>('/users', {
        method: 'POST',
        body: {
          username: username.trim(),
          full_name: fullName.trim(),
          role,
          password,
        },
        showServerMessage: true,
      });
      setUsers((prev) => [...prev, res.data]);
      setUsername('');
      setFullName('');
      setPassword('');
      setRole('petugas');
      setFormMsg({ text: `Akun "${res.data.username}" berhasil ditambahkan.`, isError: false });
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        onSessionExpired();
        return;
      }
      setFormMsg({
        text: err instanceof ApiError ? err.message : 'Gagal menambahkan akun.',
        isError: true,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateUser = async (
    target: ManagedUser,
    patch: { role?: ManagedUser['role']; is_active?: boolean }
  ) => {
    setBusyId(target.id);
    setFormMsg(null);
    try {
      const res = await apiFetch<{ data: ManagedUser }>(`/users/${target.id}`, {
        method: 'PUT',
        body: patch,
        showServerMessage: true,
      });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.data : u)));
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'unauthorized') {
        onSessionExpired();
        return;
      }
      setFormMsg({
        text: err instanceof ApiError ? err.message : 'Gagal memperbarui akun.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Form Tambah User Baru */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
        <div className="flex items-center gap-2 mb-4">
          <UserPlus className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm font-bold text-slate-900">Tambah Akun Staf / Pimpinan</h2>
        </div>

        <form onSubmit={handleCreate} autoComplete="off" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username (mis. staf.tu)"
            autoComplete="off"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-blue-500"
            required
          />
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nama Lengkap"
            autoComplete="off"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-blue-500"
            required
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ManagedUser['role'])}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-blue-500"
          >
            <option value="petugas">Petugas</option>
            <option value="pimpinan">Pimpinan</option>
            <option value="admin">Admin</option>
          </select>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min. 12 karakter)"
            autoComplete="new-password"
            minLength={12}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-blue-500"
            required
          />
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>Buat Akun</span>
          </button>
        </form>

        {formMsg && (
          <div
            className={`mt-3 px-3 py-2 rounded-lg text-xs font-medium ${
              formMsg.isError
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {formMsg.text}
          </div>
        )}
      </div>

      {/* Tabel Daftar Pengguna */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-600" />
            <h2 className="text-sm font-bold text-slate-900">Daftar Pengguna Terdaftar</h2>
          </div>
          <span className="text-xs text-slate-500">{users.length} akun</span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
            Memuat data pengguna...
          </div>
        ) : error ? (
          <div className="p-10 text-center text-xs space-y-2">
            <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
            <p className="font-semibold text-slate-700">{error}</p>
            <button
              onClick={loadUsers}
              className="px-3 py-1.5 bg-blue-50 text-blue-600 font-semibold rounded-lg"
            >
              Coba lagi
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                  <th className="py-3 px-4">Username &amp; Nama</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Login Terakhir</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{u.full_name}</span>
                        {u.id === currentUserId && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold">
                            Anda
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">@{u.username}</div>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        disabled={busyId === u.id}
                        onChange={(e) =>
                          handleUpdateUser(u, { role: e.target.value as ManagedUser['role'] })
                        }
                        className="px-2 py-1 rounded border border-slate-200 bg-white text-xs font-medium"
                      >
                        <option value="admin">admin</option>
                        <option value="petugas">petugas</option>
                        <option value="pimpinan">pimpinan</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      {u.is_active ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[11px] font-semibold">
                          <XCircle className="w-3 h-3" /> Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {u.last_login_at
                        ? new Date(u.last_login_at).toLocaleString('id-ID')
                        : 'Belum pernah login'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={busyId === u.id || u.id === currentUserId}
                        onClick={() => handleUpdateUser(u, { is_active: !u.is_active })}
                        className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] transition-colors disabled:opacity-40 ${
                          u.is_active
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
        <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          Semua perubahan akun dilindungi RBAC server-side (hanya admin) dengan password ter-hash bcrypt.
        </span>
      </div>
    </div>
  );
};
