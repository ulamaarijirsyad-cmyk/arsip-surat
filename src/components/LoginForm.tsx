import React, { useEffect, useState } from 'react';
import { Lock, User, LogIn, AlertCircle, Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { ApiError } from '../lib/api';

interface LoginFormProps {
  onLogin: (username: string, password: string) => Promise<void>;
  notice?: string;
}

const LOCAL_MAX_ATTEMPTS = 5;
const LOCAL_COOLDOWN_SECONDS = 30;

export const LoginForm: React.FC<LoginFormProps> = ({ onLogin, notice }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [failedCount, setFailedCount] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || cooldownSeconds > 0) return;

    if (!username.trim() || !password) {
      setErrorMessage('Masukkan username dan password Anda.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');
    try {
      await onLogin(username.trim(), password);
      setFailedCount(0);
      setCooldownSeconds(0);
    } catch (err) {
      const nextFails = failedCount + 1;
      setFailedCount(nextFails);

      if (err instanceof ApiError) {
        setErrorMessage(err.message);
        if ((err as { status?: number }).status === 429 || err.message.toLowerCase().includes('terlalu banyak')) {
          setCooldownSeconds(60);
        } else if (nextFails >= LOCAL_MAX_ATTEMPTS) {
          setCooldownSeconds(LOCAL_COOLDOWN_SECONDS);
          setFailedCount(0);
        }
      } else {
        setErrorMessage('Tidak dapat masuk. Coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Efek cahaya latar yang halus */}
      <div className="absolute -top-40 -left-40 w-[28rem] h-[28rem] bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-[28rem] h-[28rem] bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-white/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
        {/* Panel Kiri: Fokus Visual Logo SI-ARSIP */}
        <div className="hidden lg:flex lg:col-span-6 bg-gradient-to-br from-[#0b1936] via-[#0f2347] to-[#091326] p-10 flex-col items-center justify-center relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(45,212,191,0.14),transparent_65%)] pointer-events-none" />
          <div className="relative z-10 flex flex-col items-center text-center space-y-5">
            <img
              src="/siarsip-banner-dark.png"
              alt="Logo SI-ARSIP"
              className="w-72 max-w-full h-auto object-contain drop-shadow-lg select-none"
            />
            <p className="text-xs tracking-widest uppercase text-slate-300/80 font-medium">
              Sistem Pengarsipan Surat Operasional
            </p>
          </div>
        </div>

        {/* Panel Kanan: Form Login */}
        <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center bg-white">
          {/* Logo versi mobile */}
          <div className="flex justify-center mb-6 lg:hidden">
            <img
              src="/siarsip-banner-light.png"
              alt="Logo SI-ARSIP"
              className="h-12 w-auto object-contain"
            />
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Masuk</h1>
            <p className="text-xs text-slate-500 mt-1">
              Silakan masuk menggunakan akun SI-ARSIP Anda.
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
                  disabled={cooldownSeconds > 0}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600 transition-all disabled:opacity-60"
                  placeholder="Username"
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
                  disabled={cooldownSeconds > 0}
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600 transition-all disabled:opacity-60"
                  placeholder="Password"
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

            {cooldownSeconds > 0 && (
              <div className="flex items-start gap-2 px-3.5 py-2.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                <span>
                  Terlalu banyak percobaan gagal. Silakan tunggu{' '}
                  <strong className="font-mono">{cooldownSeconds} detik</strong> sebelum mencoba masuk kembali.
                </span>
              </div>
            )}

            {errorMessage && cooldownSeconds <= 0 && (
              <div className="flex items-start gap-2 px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <div className="space-y-1">
                  <span>{errorMessage}</span>
                  {failedCount >= 3 && (
                    <p className="text-[11px] text-rose-600/90">
                      Pastikan username &amp; password tidak tertukar (tersisa {LOCAL_MAX_ATTEMPTS - failedCount} percobaan sebelum jeda otomatis).
                    </p>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || cooldownSeconds > 0}
              className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#0f2347] to-[#0d9488] hover:from-[#163161] hover:to-[#0f766e] rounded-xl transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <LogIn className="w-4 h-4" />
              {cooldownSeconds > 0
                ? `Tunggu ${cooldownSeconds}d...`
                : isSubmitting
                  ? 'Memeriksa...'
                  : 'Masuk'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
