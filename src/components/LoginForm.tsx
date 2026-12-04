import React, { useState } from 'react';
import {
  FileText,
  Lock,
  User,
  LogIn,
  AlertCircle,
  Eye,
  EyeOff,
  ScanText,
  Clock,
  Wifi,
  ShieldCheck,
} from 'lucide-react';
import { ApiError } from '../lib/api';

interface LoginFormProps {
  onLogin: (username: string, password: string) => Promise<void>;
  notice?: string;
}

export const LoginForm: React.FC<LoginFormProps> = ({ onLogin, notice }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!username.trim() || !password) {
      setErrorMessage('Masukkan username dan password Anda.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');
    try {
      await onLogin(username.trim(), password);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Tidak dapat masuk. Coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-800/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Panel Kiri */}
        <div className="hidden lg:flex lg:col-span-6 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white p-8 flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-lg">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-bold tracking-tight">SI-ARSIP</div>
                <div className="text-xs text-sky-300 font-medium">
                  Sistem Arsip Surat Operasional
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <h2 className="text-2xl font-bold leading-snug tracking-tight">
                Arsip Surat Kantor Lebih Cepat, Rapi, dan Terlacak.
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Dirancang untuk pencarian surat masuk, dokumentasi surat keluar Non-TTE, hingga
                pelacakan disposisi internal ruangan tanpa biaya server tambahan.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                <ScanText className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-white">
                    OCR Otomatis Foto &amp; PDF
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Unggah scan surat dan isi nomor, tanggal, serta perihal otomatis.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                <Clock className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-white">
                    Pelacakan Disposisi &amp; Cetak QR
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Pantau tindak lanjut surat beserta cetak lembar disposisi resmi.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                <Wifi className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-white">
                    Dukungan WiFi Kantor (LAN / Rp 0)
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Dapat diakses bersama di jaringan internal kantor dengan aman.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              Sesi Terenkripsi &amp; RBAC
            </span>
            <span>Kompatibel SRIKANDI &amp; Non-TTE</span>
          </div>
        </div>

        {/* Panel Kanan: Form Login */}
        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center bg-white">
          <div className="flex items-center gap-3 mb-6 lg:hidden">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-sm">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 tracking-tight">
                SI-ARSIP OPERASIONAL
              </h1>
              <p className="text-xs text-slate-500">Sistem Pengarsipan Surat Kantor</p>
            </div>
          </div>

          <div className="mb-6">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Masuk ke Ruang Arsip
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Gunakan akun staf, pimpinan, atau administrator Anda.
            </p>
          </div>

          {notice && (
            <div className="mb-4 flex items-start gap-2 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block font-semibold text-slate-700 text-xs mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  placeholder="Masukkan username"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block font-semibold text-slate-700 text-xs mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                  placeholder="Masukkan password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div className="flex items-start gap-2 px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl transition-all shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <LogIn className="w-4 h-4" />
              {isSubmitting ? 'Memeriksa sesi...' : 'Masuk ke Sistem'}
            </button>
          </form>

          <p className="mt-6 text-[11px] text-slate-400 text-center leading-relaxed">
            Akses terbatas untuk staf &amp; pimpinan kantor. Hubungi administrator jika belum memiliki akun.
          </p>
        </div>
      </div>
    </div>
  );
};