import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  FileSearch,
  Lock,
  QrCode,
  ScanText,
  ShieldAlert,
  User,
} from 'lucide-react';
import { ApiError } from '../lib/api';

interface LoginFormProps {
  onLogin: (username: string, password: string) => Promise<void>;
  notice?: string;
  onBack?: () => void;
}

const LOCAL_MAX_ATTEMPTS = 5;
const LOCAL_COOLDOWN_SECONDS = 30;

export const LoginForm: React.FC<LoginFormProps> = ({ onLogin, notice, onBack }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [failedCount, setFailedCount] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark'
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.getAttribute('data-theme') === 'dark');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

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
      setErrorMessage('Masukkan nama pengguna dan kata sandi Anda.');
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
    <div
      className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12"
      style={{ backgroundColor: 'var(--surface)', color: 'var(--text)' }}
    >
      {/* Left Showcase Panel */}
      <div
        className="hidden lg:flex lg:col-span-7 relative overflow-hidden flex-col justify-between p-12 text-white"
        style={{
          background:
            'radial-gradient(circle at 18% 20%, color-mix(in srgb, var(--brand) 65%, #38bdf8) 0%, transparent 45%), radial-gradient(circle at 85% 85%, color-mix(in srgb, var(--brand) 55%, #0f172a) 0%, transparent 50%), linear-gradient(145deg, #101518 0%, color-mix(in srgb, var(--brand) 48%, #0d1317) 58%, #0c1013 100%)',
        }}
      >
        {/* Subtle dot grid */}
        <div
          className="absolute inset-0 opacity-[0.12] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.8) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />

        {/* Brand top */}
        <div className="relative z-10 flex items-center justify-between">
          <img
            src="/siarsip-banner-dark.png"
            alt="SI-ARSIP"
            className="h-12 w-auto object-contain select-none"
          />
          <span className="text-[11px] font-semibold tracking-widest uppercase px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-xs">
            Arsip Digital
          </span>
        </div>

        {/* Center copy + feature pills */}
        <div className="relative z-10 max-w-xl my-auto py-8">
          <h2 className="text-[38px] font-bold leading-[1.14] tracking-tight mb-4">
            Arsip surat lebih cepat, rapi, dan mudah dilacak.
          </h2>
          <p className="text-[15.5px] text-white/75 leading-relaxed mb-8">
            Kelola surat masuk, surat keluar, disposisi, serta pindai lampiran fisik dalam satu ruang kerja terpusat.
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-white/8 border border-white/12 p-3.5 backdrop-blur-xs">
              <ScanText className="w-5 h-5 mb-2 text-sky-300" />
              <div className="text-xs font-semibold">OCR Otomatis</div>
              <div className="text-[11px] text-white/65 mt-0.5">Baca PDF & gambar</div>
            </div>
            <div className="rounded-xl bg-white/8 border border-white/12 p-3.5 backdrop-blur-xs">
              <QrCode className="w-5 h-5 mb-2 text-sky-300" />
              <div className="text-xs font-semibold">Label QR ISO</div>
              <div className="text-[11px] text-white/65 mt-0.5">Terkoneksi ke arsip</div>
            </div>
            <div className="rounded-xl bg-white/8 border border-white/12 p-3.5 backdrop-blur-xs">
              <FileSearch className="w-5 h-5 mb-2 text-amber-300" />
              <div className="text-xs font-semibold">Cari Instan</div>
              <div className="text-[11px] text-white/65 mt-0.5">Pintasan Ctrl+K</div>
            </div>
          </div>
        </div>

        {/* Footer note */}
        <div className="relative z-10 flex items-center justify-between text-xs text-white/55 pt-4 border-t border-white/10">
          <span>© {new Date().getFullYear()} SI-ARSIP</span>
          <span>Sistem Informasi Pengarsipan Surat Operasional</span>
        </div>
      </div>

      {/* Right Login Panel */}
      <div
        className="lg:col-span-5 flex flex-col justify-center px-6 sm:px-12 lg:px-14 py-10 relative"
        style={{ backgroundColor: 'var(--surface)' }}
      >
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="absolute top-6 left-6 sm:left-12 lg:left-14 inline-flex items-center gap-1.5 text-xs font-medium hover:text-brand transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Beranda</span>
          </button>
        )}
        <div className="w-full max-w-[380px] mx-auto">
          {/* Mobile brand */}
          <div className="flex lg:hidden justify-center mb-8">
            <img
              src={isDark ? '/siarsip-banner-dark.png' : '/siarsip-banner-light.png'}
              alt="SI-ARSIP"
              className="h-12 w-auto object-contain"
            />
          </div>

          <div className="mb-7">
            <h1 className="text-[28px] font-bold tracking-tight leading-tight">
              Selamat datang
            </h1>
            <p className="text-[14px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
              Masuk ke akun Anda untuk mengelola arsip surat.
            </p>
          </div>

          {notice && (
            <div
              className="mb-5 flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium border"
              style={{
                backgroundColor: 'var(--brand-soft)',
                borderColor: 'var(--brand)',
                color: 'var(--brand-text)',
              }}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-[13px] font-semibold mb-1.5"
              >
                Nama pengguna
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  id="login-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  disabled={cooldownSeconds > 0}
                  placeholder="Masukkan username"
                  className="w-full h-[46px] pl-10 pr-3.5 rounded-lg border text-[14.5px] outline-none transition-all disabled:opacity-60 focus:border-brand focus:ring-3 focus:ring-black/5"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text)',
                  }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[13px] font-semibold mb-1.5"
              >
                Kata sandi
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  disabled={cooldownSeconds > 0}
                  placeholder="Masukkan kata sandi"
                  className="w-full h-[46px] pl-10 pr-11 rounded-lg border text-[14.5px] outline-none transition-all disabled:opacity-60 focus:border-brand focus:ring-3 focus:ring-black/5"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md hover:bg-black/5 transition-colors"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {cooldownSeconds > 0 && (
              <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                <span>
                  Terlalu banyak percobaan gagal. Tunggu{' '}
                  <strong className="font-mono">{cooldownSeconds} detik</strong> sebelum mencoba kembali.
                </span>
              </div>
            )}

            {errorMessage && cooldownSeconds <= 0 && (
              <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <div className="space-y-0.5">
                  <span>{errorMessage}</span>
                  {failedCount >= 3 && (
                    <p className="text-[11px] text-rose-600/90">
                      Sisa {LOCAL_MAX_ATTEMPTS - failedCount} percobaan sebelum jeda otomatis.
                    </p>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || cooldownSeconds > 0}
              className="w-full h-[46px] mt-2 rounded-lg text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-all hover:opacity-92 hover:-translate-y-px active:translate-y-0 disabled:opacity-60 disabled:cursor-not-allowed shadow-sm"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              <span>
                {cooldownSeconds > 0
                  ? `Tunggu ${cooldownSeconds}d...`
                  : isSubmitting
                    ? 'Memeriksa...'
                    : 'Masuk'}
              </span>
              {!isSubmitting && cooldownSeconds <= 0 && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-center text-xs mt-8 lg:hidden" style={{ color: 'var(--text-muted)' }}>
            © {new Date().getFullYear()} SI-ARSIP
          </p>
        </div>
      </div>
    </div>
  );
};
