import React, { useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, ShieldAlert } from 'lucide-react';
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
      className="min-h-screen w-full flex flex-col items-center justify-center p-6 select-none"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      <div className="w-full max-w-[330px] flex flex-col items-center">
        {/* Real SI-ARSIP Logo */}
        <img
          src={isDark ? '/siarsip-banner-dark.png' : '/siarsip-banner-light.png'}
          alt="SI-ARSIP"
          className="h-14 w-auto object-contain mb-6"
        />

        {notice && (
          <div
            className="w-full mb-4 px-4 py-2.5 rounded-md text-center text-sm font-medium border"
            style={{
              backgroundColor: 'var(--brand-soft)',
              borderColor: 'var(--brand)',
              color: 'var(--brand-text)',
            }}
          >
            {notice}
          </div>
        )}

        <p className="text-[14px] mb-4" style={{ color: 'var(--text-muted)' }}>
          Mohon masuk.
        </p>

        <form onSubmit={handleSubmit} className="w-full space-y-2.5">
          <div className="relative">
            <label
              htmlFor="login-username"
              className="block text-[11.5px] font-medium px-3 pt-2 pb-0.5 absolute left-0 top-0 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            >
              Nama pengguna
            </label>
            <input
              id="login-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              disabled={cooldownSeconds > 0}
              className="w-full h-[54px] px-3 pt-5 pb-1.5 rounded-md border text-[14.5px] outline-none transition-colors disabled:opacity-60 focus:border-brand"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text)',
              }}
            />
          </div>

          <div className="relative">
            <label
              htmlFor="login-password"
              className="block text-[11.5px] font-medium px-3 pt-2 pb-0.5 absolute left-0 top-0 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            >
              Kata sandi
            </label>
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              disabled={cooldownSeconds > 0}
              className="w-full h-[54px] pl-3 pr-10 pt-5 pb-1.5 rounded-md border text-[14.5px] outline-none transition-colors disabled:opacity-60 focus:border-brand"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text)',
              }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded hover:bg-black/5 transition-colors"
              style={{ color: 'var(--text-muted)' }}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {cooldownSeconds > 0 && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-md border border-amber-300 bg-amber-50 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <span>
                Terlalu banyak percobaan gagal. Tunggu{' '}
                <strong className="font-mono">{cooldownSeconds} detik</strong> sebelum mencoba kembali.
              </span>
            </div>
          )}

          {errorMessage && cooldownSeconds <= 0 && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-md border border-rose-200 bg-rose-50 text-xs text-rose-700">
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
            className="w-full h-[44px] mt-1 rounded-md text-white text-[15px] font-semibold transition-opacity hover:opacity-92 disabled:opacity-60 disabled:cursor-not-allowed shadow-xs"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            {cooldownSeconds > 0
              ? `Tunggu ${cooldownSeconds}d...`
              : isSubmitting
                ? 'Memeriksa...'
                : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
};
