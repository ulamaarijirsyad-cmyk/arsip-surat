import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  FileText,
  FolderArchive,
  Inbox,
  Layers,
  Mail,
  Moon,
  Printer,
  QrCode,
  ScanText,
  ShieldCheck,
  Sun,
  Upload,
  Wifi,
} from 'lucide-react';

interface LandingHomeProps {
  onGoLogin: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const FEATURES = [
  {
    icon: Upload,
    title: 'Unggah Massal 1 File = 1 Surat',
    desc: 'Seret puluhan PDF atau foto surat sekaligus; sistem otomatis memisahkan tiap file menjadi satu arsip tersendiri.',
  },
  {
    icon: ScanText,
    title: 'Ekstraksi OCR Otomatis',
    desc: 'Membaca nomor surat, tanggal, pengirim, perihal, dan kategori langsung dari teks PDF maupun hasil pindai gambar.',
  },
  {
    icon: Inbox,
    title: 'Alur Disposisi Terpantau',
    desc: 'Catat instruksi pimpinan, pantau status tindak lanjut, dan lihat daftar surat yang menunggu disposisi dalam satu layar.',
  },
  {
    icon: QrCode,
    title: 'Label QR ISO & Buku Agenda',
    desc: 'Cetak stiker QR untuk map/ordner fisik yang langsung membuka detail surat saat dipindai, plus cetak lembar disposisi.',
  },
  {
    icon: FileSearch,
    title: 'Pencarian Instan (Ctrl+K)',
    desc: 'Temukan arsip berdasarkan nomor surat, perihal, instansi pengirim, kategori, rentang tanggal, atau status lampiran.',
  },
  {
    icon: ShieldCheck,
    title: 'Hak Akses Admin & Petugas',
    desc: 'Pemisahan peran yang jelas antara petugas pencatatan harian dan administrator pengelola pengguna, audit log, dan backup.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Unggah / Pindai Berkas',
    desc: 'Masukkan satu atau puluhan file PDF, JPG, atau PNG melalui menu Unggah Massal.',
  },
  {
    step: '02',
    title: 'Pembacaan Metadata',
    desc: 'OCR mengekstrak nomor, tanggal, pengirim, perihal, dan mengelompokkan kategori secara otomatis.',
  },
  {
    step: '03',
    title: 'Disposisi & Pengarsipan',
    desc: 'Tambahkan catatan disposisi, label warna, dan cetak kode QR untuk penyimpanan ordner fisik.',
  },
  {
    step: '04',
    title: 'Cari, Analitik & Backup',
    desc: 'Pantau statistik arsip bulanan, ekspor laporan Excel/CSV, dan simpan cadangan rutin.',
  },
];

const MOCK_CARDS = [
  { title: 'Undangan Rakor Evaluasi', sender: 'Bapenda Jateng', tag: 'Undangan', color: '#0284c7' },
  { title: 'Laporan Inventaris Ordner', sender: 'Pengelola Arsip', tag: 'Laporan', color: '#0f766e' },
  { title: 'Surat Tugas Monitoring', sender: 'Kepala UPPD', tag: 'Disposisi', color: '#d97706' },
  { title: 'Permohonan Jaringan LAN', sender: 'Diskominfo Jateng', tag: 'Penting', color: '#dc2626' },
  { title: 'Keputusan Jadwal Piket', sender: 'Subbag TU', tag: 'Arsip', color: '#475569' },
  { title: 'Pemberitahuan Layanan', sender: 'Setda Provinsi', tag: 'Disposisi', color: '#d97706' },
];

const NAV_ITEMS = [
  { id: 'top', label: 'Beranda' },
  { id: 'fitur', label: 'Fitur' },
  { id: 'alur', label: 'Alur Kerja' },
  { id: 'keunggulan', label: 'Keunggulan' },
] as const;

const MARQUEE_ITEMS = [
  'OCR PDF & FOTO OTOMATIS',
  'UNGGAH MASSAL 1 FILE = 1 SURAT',
  'DISPOSISI TERPANTAU',
  'LABEL QR ISO/IEC 18004',
  'AUDIT LOG & BACKUP',
  'BAHASA ID / EN',
  'MODE TERANG & GELAP',
  'AKSES WIFI (LAN)',
];

type NavSectionId = (typeof NAV_ITEMS)[number]['id'];

type FloatKind = 'bubble' | 'mail' | 'file' | 'qr' | 'check' | 'inbox';

interface FloatSeed {
  id: number;
  kind: FloatKind;
  xPct: number;
  yPct: number;
  size: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  opacity: number;
}

interface Ripple {
  id: number;
  x: number;
  y: number;
}

const FLOAT_SEEDS: FloatSeed[] = [
  { id: 1, kind: 'mail', xPct: 0.05, yPct: 0.16, size: 46, vx: 0.28, vy: 0.16, rot: -10, vRot: 0.14, opacity: 0.72 },
  { id: 2, kind: 'bubble', xPct: 0.13, yPct: 0.08, size: 22, vx: -0.22, vy: 0.26, rot: 0, vRot: 0, opacity: 0.55 },
  { id: 3, kind: 'file', xPct: 0.91, yPct: 0.14, size: 48, vx: -0.25, vy: 0.18, rot: 12, vRot: -0.16, opacity: 0.7 },
  { id: 4, kind: 'bubble', xPct: 0.84, yPct: 0.09, size: 30, vx: 0.2, vy: 0.24, rot: 0, vRot: 0, opacity: 0.45 },
  { id: 5, kind: 'qr', xPct: 0.47, yPct: 0.08, size: 42, vx: 0.3, vy: -0.18, rot: 6, vRot: 0.18, opacity: 0.65 },
  { id: 6, kind: 'bubble', xPct: 0.03, yPct: 0.56, size: 36, vx: 0.24, vy: -0.22, rot: 0, vRot: 0, opacity: 0.42 },
  { id: 7, kind: 'inbox', xPct: 0.08, yPct: 0.8, size: 44, vx: 0.26, vy: -0.2, rot: -8, vRot: 0.12, opacity: 0.68 },
  { id: 8, kind: 'bubble', xPct: 0.24, yPct: 0.88, size: 18, vx: -0.28, vy: -0.24, rot: 0, vRot: 0, opacity: 0.5 },
  { id: 9, kind: 'check', xPct: 0.42, yPct: 0.84, size: 38, vx: 0.22, vy: -0.25, rot: -6, vRot: -0.14, opacity: 0.62 },
  { id: 10, kind: 'mail', xPct: 0.94, yPct: 0.58, size: 44, vx: -0.28, vy: -0.18, rot: 14, vRot: -0.15, opacity: 0.68 },
  { id: 11, kind: 'bubble', xPct: 0.89, yPct: 0.82, size: 28, vx: -0.2, vy: -0.26, rot: 0, vRot: 0, opacity: 0.48 },
  { id: 12, kind: 'bubble', xPct: 0.58, yPct: 0.12, size: 16, vx: -0.25, vy: 0.22, rot: 0, vRot: 0, opacity: 0.52 },
  { id: 13, kind: 'file', xPct: 0.72, yPct: 0.86, size: 40, vx: -0.22, vy: -0.18, rot: -12, vRot: 0.14, opacity: 0.6 },
  { id: 14, kind: 'bubble', xPct: 0.35, yPct: 0.15, size: 24, vx: 0.24, vy: 0.2, rot: 0, vRot: 0, opacity: 0.4 },
  { id: 15, kind: 'bubble', xPct: 0.96, yPct: 0.36, size: 19, vx: -0.24, vy: 0.22, rot: 0, vRot: 0, opacity: 0.5 },
  { id: 16, kind: 'bubble', xPct: 0.02, yPct: 0.34, size: 15, vx: 0.22, vy: 0.2, rot: 0, vRot: 0, opacity: 0.52 },
];

export const LandingHome: React.FC<LandingHomeProps> = ({
  onGoLogin,
  darkMode,
  onToggleDarkMode,
}) => {
  const [activeSection, setActiveSection] = useState<NavSectionId>('top');
  const [slideIdx, setSlideIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const heroRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const physicsRef = useRef<
    {
      x: number;
      y: number;
      vx: number;
      vy: number;
      baseVx: number;
      baseVy: number;
      rot: number;
      vRot: number;
      size: number;
    }[]
  >([]);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });
  const rippleIdRef = useRef(0);

  const MOCK_SLIDES = [
    { key: 'dasbor', label: 'Dasbor', path: 'si-arsip · dasbor-utama' },
    { key: 'dokumen', label: 'Dokumen', path: 'si-arsip · arsip-dokumen' },
    { key: 'disposisi', label: 'Disposisi', path: 'si-arsip · kotak-masuk-disposisi' },
    { key: 'analitik', label: 'Analitik', path: 'si-arsip · analitik-arsip' },
  ] as const;

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % MOCK_SLIDES.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [isPaused, MOCK_SLIDES.length]);

  useEffect(() => {
    const ids = NAV_ITEMS.map((n) => n.id);
    const onScroll = () => {
      const scrollPos = window.scrollY + 140;
      let current: NavSectionId = 'top';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollPos) {
          current = id;
        }
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40) {
        current = 'keunggulan';
      }
      setActiveSection(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Autonomous drifting + cursor repulsion + click impulse animation for Hero canvas
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;

    const initPhysics = () => {
      const rect = hero.getBoundingClientRect();
      const w = Math.max(rect.width, 320);
      const h = Math.max(rect.height - 44, 360);
      physicsRef.current = FLOAT_SEEDS.map((s) => ({
        x: s.xPct * w,
        y: s.yPct * h,
        vx: s.vx,
        vy: s.vy,
        baseVx: s.vx,
        baseVy: s.vy,
        rot: s.rot,
        vRot: s.vRot,
        size: s.size,
      }));
      physicsRef.current.forEach((p, idx) => {
        const el = itemRefs.current[idx];
        if (el) {
          el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%) rotate(${p.rot}deg)`;
        }
      });
    };

    initPhysics();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    const step = () => {
      const rect = hero.getBoundingClientRect();
      const w = Math.max(rect.width, 320);
      const h = Math.max(rect.height - 44, 360); // keep above marquee strip
      const ptr = pointerRef.current;

      for (let i = 0; i < physicsRef.current.length; i++) {
        const p = physicsRef.current[i];

        // Gentle cursor repulsion
        if (ptr.active) {
          const dx = p.x - ptr.x;
          const dy = p.y - ptr.y;
          const dist = Math.hypot(dx, dy);
          const repulseRadius = 135;
          if (dist > 0.1 && dist < repulseRadius) {
            const force = ((repulseRadius - dist) / repulseRadius) * 0.42;
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
          }
        }

        // Smoothly damp extra impulse back toward autonomous drift speed
        p.vx += (p.baseVx - p.vx) * 0.015;
        p.vy += (p.baseVy - p.vy) * 0.015;

        // Clamp max velocity
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > 7.5) {
          p.vx = (p.vx / speed) * 7.5;
          p.vy = (p.vy / speed) * 7.5;
        }

        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;

        const pad = p.size * 0.55;
        if (p.x < pad) {
          p.x = pad;
          p.vx = Math.abs(p.vx);
          p.baseVx = Math.abs(p.baseVx);
        } else if (p.x > w - pad) {
          p.x = w - pad;
          p.vx = -Math.abs(p.vx);
          p.baseVx = -Math.abs(p.baseVx);
        }

        if (p.y < pad) {
          p.y = pad;
          p.vy = Math.abs(p.vy);
          p.baseVy = Math.abs(p.baseVy);
        } else if (p.y > h - pad) {
          p.y = h - pad;
          p.vy = -Math.abs(p.vy);
          p.baseVy = -Math.abs(p.baseVy);
        }

        const el = itemRefs.current[i];
        if (el) {
          el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${p.rot.toFixed(1)}deg)`;
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const hero = heroRef.current;
    if (!hero) return;
    const rect = hero.getBoundingClientRect();
    pointerRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    };
  };

  const handleHeroPointerLeave = () => {
    pointerRef.current.active = false;
  };

  const triggerBurstAt = (cx: number, cy: number) => {
    const id = ++rippleIdRef.current;
    setRipples((prev) => [...prev.slice(-5), { id, x: cx, y: cy }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 800);

    for (const p of physicsRef.current) {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.hypot(dx, dy);
      const radius = 280;
      if (dist < radius) {
        const safeDist = Math.max(dist, 8);
        const impulse = ((radius - dist) / radius) * 5.2;
        p.vx += (dx / safeDist) * impulse;
        p.vy += (dy / safeDist) * impulse;
        p.vRot += (Math.random() - 0.5) * 0.45;
      }
    }
  };

  const handleHeroPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    // Do not hijack clicks on buttons, links, or interactive controls
    if (target.closest('button, a, [data-no-burst="true"]')) return;
    const hero = heroRef.current;
    if (!hero) return;
    const rect = hero.getBoundingClientRect();
    triggerBurstAt(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, id: NavSectionId) => {
    e.preventDefault();
    setActiveSection(id);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderFloatIcon = (kind: FloatKind) => {
    switch (kind) {
      case 'mail':
        return <Mail className="w-5 h-5" />;
      case 'file':
        return <FileText className="w-5 h-5" />;
      case 'qr':
        return <QrCode className="w-5 h-5" />;
      case 'check':
        return <CheckCircle2 className="w-5 h-5" />;
      case 'inbox':
        return <Inbox className="w-5 h-5" />;
      default:
        return null;
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      {/* Navbar */}
      <header
        className="sticky top-0 z-40 h-[62px] border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 88%, transparent)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="max-w-[1440px] mx-auto h-full px-5 sm:px-8 lg:px-10 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center shrink-0">
            <img
              src={darkMode ? '/siarsip-banner-dark.png' : '/siarsip-banner-light.png'}
              alt="SI-ARSIP"
              className="h-9 lg:h-10 w-auto object-contain select-none"
            />
          </a>

          <nav
            className="hidden md:flex items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
            }}
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => handleNavClick(e, item.id)}
                  className={`relative px-4 py-1.5 rounded-lg text-[13.5px] transition-all ${
                    isActive ? 'font-semibold shadow-2xs' : 'font-medium hover:opacity-100 opacity-75'
                  }`}
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--brand-soft)',
                          color: 'var(--brand-text)',
                        }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      className="absolute left-3 right-3 -bottom-[1px] h-[2px] rounded-full"
                      style={{ backgroundColor: 'var(--brand)' }}
                    />
                  )}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleDarkMode}
              title={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
              className="w-9 h-9 rounded-lg border flex items-center justify-center hover:bg-black/5 transition-colors"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onGoLogin}
              className="h-9 px-4 rounded-lg text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              <span>Masuk</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Full-Viewport Hero Section with Interactive Floating Mail/Bubbles & Running Marquee */}
      <section
        id="top"
        ref={heroRef}
        onPointerMove={handleHeroPointerMove}
        onPointerLeave={handleHeroPointerLeave}
        onPointerDown={handleHeroPointerDown}
        className="relative overflow-hidden border-b min-h-[calc(100vh-62px)] flex flex-col justify-between cursor-default"
        style={{ borderColor: 'var(--border)' }}
      >
        {/* Subtle radial glow & dot grid */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 14% 24%, color-mix(in srgb, var(--brand) 18%, transparent) 0%, transparent 48%), radial-gradient(circle at 86% 28%, color-mix(in srgb, #38bdf8 16%, transparent) 0%, transparent 46%), radial-gradient(circle at 52% 88%, color-mix(in srgb, var(--brand) 10%, transparent) 0%, transparent 40%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none opacity-30"
          style={{
            backgroundImage: 'radial-gradient(var(--border-strong) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        {/* Interactive Floating Bubbles & Mail Icons Layer */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          {ripples.map((r) => (
            <span
              key={r.id}
              className="siarsip-ripple absolute rounded-full border-2"
              style={{
                left: r.x,
                top: r.y,
                width: 96,
                height: 96,
                borderColor: 'color-mix(in srgb, var(--brand) 55%, transparent)',
                backgroundColor: 'color-mix(in srgb, var(--brand) 8%, transparent)',
              }}
            />
          ))}

          {FLOAT_SEEDS.map((s, idx) => {
            const isBubble = s.kind === 'bubble';
            return (
              <div
                key={s.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                className={`absolute top-0 left-0 will-change-transform select-none flex items-center justify-center ${
                  isBubble ? 'rounded-full border' : 'rounded-2xl border shadow-sm backdrop-blur-[2px]'
                }`}
                style={{
                  width: s.size,
                  height: s.size,
                  opacity: s.opacity,
                  backgroundColor: isBubble
                    ? 'color-mix(in srgb, var(--brand) 12%, transparent)'
                    : 'color-mix(in srgb, var(--surface) 78%, transparent)',
                  borderColor: isBubble
                    ? 'color-mix(in srgb, var(--brand) 28%, transparent)'
                    : 'color-mix(in srgb, var(--brand) 26%, var(--border))',
                  color: 'var(--brand)',
                }}
              >
                {!isBubble && renderFloatIcon(s.kind)}
              </div>
            );
          })}
        </div>

        {/* Main Hero Content */}
        <div className="relative z-10 flex-1 flex items-center w-full">
          <div className="max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left Hero Copy */}
            <div className="lg:col-span-5 space-y-6 lg:space-y-7">
              <div
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-[13px] font-semibold backdrop-blur-xs"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--brand-soft) 92%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--brand) 32%, transparent)',
                  color: 'var(--brand-text)',
                }}
              >
                <FolderArchive className="w-4 h-4" />
                <span>Sistem Informasi Pengarsipan Surat Operasional</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] xl:text-[62px] font-extrabold tracking-tight leading-[1.08]">
                Kelola arsip surat lebih cepat, rapi, dan siap dilacak.
              </h1>

              <p
                className="text-[15.5px] lg:text-[17.5px] leading-relaxed max-w-xl"
                style={{ color: 'var(--text-muted)' }}
              >
                Ubah tumpukan surat masuk, surat keluar, dan lampiran fisik menjadi arsip digital
                yang mudah dicari—lengkap dengan OCR otomatis, unggah massal, disposisi, dan label
                QR ISO dalam satu ruang kerja.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={onGoLogin}
                  className="h-12 px-7 rounded-xl text-white text-[15px] font-semibold inline-flex items-center gap-2 shadow-md transition-opacity hover:opacity-90"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  <span>Masuk ke Aplikasi</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#alur"
                  onClick={(e) => handleNavClick(e, 'alur')}
                  className="h-12 px-6 rounded-xl border text-[15px] font-semibold inline-flex items-center gap-2 hover:bg-black/5 transition-colors backdrop-blur-xs"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--surface) 90%, transparent)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text)',
                  }}
                >
                  Lihat Alur Kerja
                </a>
              </div>

              <div
                className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-4 text-[13.5px] font-medium border-t"
                style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                  OCR PDF &amp; Foto
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                  Unggah Massal 1=1
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                  Mode Terang &amp; Gelap
                </span>
              </div>
            </div>

            {/* Right App Window Mockup — Auto-Sliding Carousel (Enlarged) */}
            <div
              data-no-burst="true"
              className="lg:col-span-7"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
            >
              <div
                className="rounded-2xl border shadow-2xl overflow-hidden"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
              >
                {/* Browser chrome */}
                <div
                  className="h-10 px-4 border-b flex items-center justify-between gap-3"
                  style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-rose-400" />
                    <span className="w-3 h-3 rounded-full bg-amber-400" />
                    <span className="w-3 h-3 rounded-full bg-emerald-400" />
                  </div>
                  <div
                    className="text-xs font-mono px-3.5 py-0.5 rounded border truncate max-w-[290px]"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {MOCK_SLIDES[slideIdx].path}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Halaman sebelumnya"
                      onClick={() => setSlideIdx((p) => (p - 1 + MOCK_SLIDES.length) % MOCK_SLIDES.length)}
                      className="w-7 h-7 rounded flex items-center justify-center hover:bg-black/10 transition-colors"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Halaman berikutnya"
                      onClick={() => setSlideIdx((p) => (p + 1) % MOCK_SLIDES.length)}
                      className="w-7 h-7 rounded flex items-center justify-center hover:bg-black/10 transition-colors"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Mini App Topbar */}
                <div
                  className="h-11 px-4 text-white flex items-center justify-between gap-3"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  <span className="text-[13px] font-bold tracking-wide">SI-ARSIP</span>
                  <div className="hidden sm:flex flex-1 max-w-[260px] h-7 px-3 rounded bg-black/20 border border-white/25 items-center text-[11px] text-white/85">
                    Cari nomor, perihal...
                  </div>
                  <span className="px-2.5 py-1 rounded bg-white/20 text-[11px] font-semibold">
                    + Unggah
                  </span>
                </div>

                {/* Mini App Body */}
                <div className="grid grid-cols-12 min-h-[340px] lg:min-h-[395px]">
                  {/* Interactive Mini Sidebar */}
                  <div
                    className="hidden sm:flex sm:col-span-3 flex-col gap-1.5 p-3 text-xs"
                    style={{ backgroundColor: 'var(--sidebar-bg)', color: 'var(--sidebar-text)' }}
                  >
                    {MOCK_SLIDES.map((sl, idx) => {
                      const active = slideIdx === idx;
                      return (
                        <button
                          key={sl.key}
                          type="button"
                          onClick={() => setSlideIdx(idx)}
                          className="w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center justify-between"
                          style={
                            active
                              ? {
                                  backgroundColor: 'color-mix(in srgb, var(--brand) 38%, transparent)',
                                  color: '#ffffff',
                                  fontWeight: 600,
                                }
                              : { opacity: 0.78 }
                          }
                        >
                          <span>{sl.label}</span>
                          {sl.key === 'disposisi' && (
                            <span className="px-1.5 rounded-full bg-white/15 text-[10px]">12</span>
                          )}
                        </button>
                      );
                    })}
                    <div className="px-2.5 py-1.5 opacity-55">Atribut</div>
                    <div className="px-2.5 py-1.5 opacity-55">Tasks</div>
                  </div>

                  {/* Sliding Carousel Track */}
                  <div className="col-span-12 sm:col-span-9 overflow-hidden relative">
                    <div
                      className="flex h-full transition-transform duration-500 ease-out"
                      style={{
                        width: `${MOCK_SLIDES.length * 100}%`,
                        transform: `translateX(-${(slideIdx * 100) / MOCK_SLIDES.length}%)`,
                      }}
                    >
                      {/* Slide 1: Dasbor */}
                      <div
                        className="p-4 space-y-3 shrink-0"
                        style={{ width: `${100 / MOCK_SLIDES.length}%` }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[13px] font-semibold">Baru Ditambahkan</span>
                          <span
                            className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full"
                            style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                          >
                            OCR Aktif
                          </span>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                          {MOCK_CARDS.map((card) => (
                            <div
                              key={card.title}
                              className="rounded-xl border overflow-hidden flex flex-col"
                              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                            >
                              <div
                                className="h-[76px] lg:h-[86px] p-2.5 flex flex-col justify-between border-b relative"
                                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                              >
                                <span
                                  className="self-end text-[9px] font-semibold px-1.5 py-0.5 rounded text-white"
                                  style={{ backgroundColor: card.color }}
                                >
                                  {card.tag}
                                </span>
                                <div className="space-y-1.5 pr-5">
                                  <div className="h-1.5 w-4/5 rounded" style={{ backgroundColor: 'var(--border-strong)' }} />
                                  <div className="h-1.5 w-1/2 rounded" style={{ backgroundColor: 'var(--border)' }} />
                                </div>
                              </div>
                              <div className="p-2.5">
                                <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--brand-text)' }}>
                                  {card.title}
                                </div>
                                <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                  {card.sender}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Slide 2: Dokumen */}
                      <div
                        className="p-4 space-y-3 shrink-0"
                        style={{ width: `${100 / MOCK_SLIDES.length}%` }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[13px] font-semibold">Arsip Dokumen</span>
                          <span
                            className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full"
                            style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                          >
                            43 Surat
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <div className="flex-1 h-7 rounded-lg border px-2.5 flex items-center text-[10.5px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                            Cari perihal, nomor surat...
                          </div>
                          <div className="h-7 rounded-lg border px-2.5 flex items-center text-[10.5px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                            Semua Kategori
                          </div>
                        </div>
                        <div className="space-y-2.5">
                          {[
                            { no: '094/184/INSPEKTORAT/XII/2026', judul: 'Surat Tugas Pendampingan Pemeriksaan', tag: 'Surat Tugas' },
                            { no: '045/172/UPPD/XII/2026', judul: 'Permohonan Dukungan Arsip Digital', tag: 'Permohonan' },
                            { no: '005/159/SETDA/XII/2026', judul: 'Undangan Apel Gabungan Akhir Tahun', tag: 'Undangan' },
                            { no: '045/148/ARPUS/XII/2026', judul: 'Laporan Pembinaan Kearsipan Triwulan IV', tag: 'Laporan' },
                          ].map((row) => (
                            <div
                              key={row.no}
                              className="p-2.5 rounded-xl border flex items-center justify-between gap-2.5"
                              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--brand-text)' }}>{row.judul}</div>
                                <div className="text-[9.5px] font-mono truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>{row.no}</div>
                              </div>
                              <span
                                className="shrink-0 text-[9.5px] font-semibold px-2 py-0.5 rounded border"
                                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                              >
                                {row.tag}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Slide 3: Disposisi */}
                      <div
                        className="p-4 space-y-3 shrink-0"
                        style={{ width: `${100 / MOCK_SLIDES.length}%` }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[13px] font-semibold">Kotak Masuk Disposisi</span>
                          <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600">
                            12 Menunggu
                          </span>
                        </div>
                        <div className="space-y-2.5">
                          {[
                            { inst: 'Inspektorat Provinsi', title: 'Pendampingan Pemeriksaan Administrasi', st: 'Belum Didisposisi', color: '#d97706' },
                            { inst: 'Diskominfo Jateng', title: 'Dukungan Kapasitas Penyimpanan Digital', st: 'Diteruskan', color: '#0284c7' },
                            { inst: 'Setda Provinsi Jateng', title: 'Apel Gabungan & Evaluasi Akhir Tahun', st: 'Belum Didisposisi', color: '#d97706' },
                            { inst: 'Dinas Arsip & Perpustakaan', title: 'Pembinaan Kearsipan Triwulan IV', st: 'Selesai', color: '#059669' },
                          ].map((d) => (
                            <div
                              key={d.title}
                              className="p-2.5 rounded-xl border flex items-center justify-between gap-2.5"
                              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold truncate">{d.title}</div>
                                <div className="text-[9.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>{d.inst}</div>
                              </div>
                              <span
                                className="shrink-0 text-[9.5px] font-semibold px-2 py-0.5 rounded-full text-white"
                                style={{ backgroundColor: d.color }}
                              >
                                {d.st}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Slide 4: Analitik */}
                      <div
                        className="p-4 space-y-3 shrink-0"
                        style={{ width: `${100 / MOCK_SLIDES.length}%` }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[13px] font-semibold">Analitik &amp; Ringkasan</span>
                          <span
                            className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full"
                            style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                          >
                            Real-time
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5">
                          {[
                            { label: 'Total Arsip', val: '43' },
                            { label: 'Surat Masuk', val: '42' },
                            { label: 'Surat Keluar', val: '1' },
                          ].map((k) => (
                            <div
                              key={k.label}
                              className="p-3 rounded-xl border text-center"
                              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                            >
                              <div className="text-lg font-bold" style={{ color: 'var(--brand-text)' }}>{k.val}</div>
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{k.label}</div>
                            </div>
                          ))}
                        </div>
                        <div
                          className="p-3.5 rounded-xl border space-y-2.5"
                          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                        >
                          <div className="text-[11px] font-semibold">Distribusi Kategori Surat</div>
                          {[
                            { name: 'Undangan', pct: 76, count: 5 },
                            { name: 'Permohonan', pct: 60, count: 4 },
                            { name: 'Laporan', pct: 60, count: 4 },
                            { name: 'Surat Tugas', pct: 45, count: 3 },
                          ].map((b) => (
                            <div key={b.name} className="space-y-1">
                              <div className="flex justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                <span>{b.name}</span>
                                <span>{b.count}</span>
                              </div>
                              <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border)' }}>
                                <div className="h-full rounded-full" style={{ width: `${b.pct}%`, backgroundColor: 'var(--brand)' }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Carousel indicator dots */}
                <div
                  className="h-9 px-3 border-t flex items-center justify-center gap-2"
                  style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  {MOCK_SLIDES.map((sl, idx) => (
                    <button
                      key={sl.key}
                      type="button"
                      aria-label={`Tampilkan ${sl.label}`}
                      onClick={() => setSlideIdx(idx)}
                      className="h-1.5 rounded-full transition-all duration-300"
                      style={{
                        width: slideIdx === idx ? 24 : 7,
                        backgroundColor: slideIdx === idx ? 'var(--brand)' : 'var(--border-strong)',
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Running Marquee Ticker Strip */}
        <div
          data-no-burst="true"
          className="siarsip-marquee-wrap relative z-10 w-full overflow-hidden py-2.5 text-white select-none"
          style={{ backgroundColor: 'var(--brand)' }}
        >
          <div className="siarsip-marquee-track text-[12px] sm:text-[12.5px] font-bold tracking-[0.08em] uppercase">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
              <span key={`${item}-${idx}`} className="inline-flex items-center shrink-0 px-5 gap-5">
                <span>{item}</span>
                <span className="opacity-70 text-[10px]">✦</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Fitur Utama */}
      <section id="fitur" className="max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-16 lg:py-20 space-y-9">
        <div className="max-w-2xl space-y-2.5">
          <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-tight">Fitur Utama</h2>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            Dirancang khusus untuk kebutuhan administrasi persuratan operasional dari pencatatan hingga pelaporan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-xl border p-6 space-y-3 transition-colors hover:border-brand"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div
                  className="w-11 h-11 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold">{f.title}</h3>
                <p className="text-[13.5px] sm:text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Alur Kerja */}
      <section
        id="alur"
        className="border-y"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-16 lg:py-20 space-y-9">
          <div className="max-w-2xl space-y-2.5">
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-tight">Alur Kerja Arsip</h2>
            <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
              Empat langkah sederhana dari dokumen fisik menjadi arsip digital terindeks.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {WORKFLOW_STEPS.map((s) => (
              <div
                key={s.step}
                className="rounded-xl border p-6 space-y-2.5"
                style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <span
                  className="inline-block font-mono text-xs font-bold px-2.5 py-0.5 rounded"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                >
                  {s.step}
                </span>
                <h3 className="text-base font-semibold pt-1">{s.title}</h3>
                <p className="text-[13.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Keunggulan Ringkas */}
      <section id="keunggulan" className="max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-16 lg:py-20">
        <div
          className="rounded-2xl border p-7 sm:p-9 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-9 items-center"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="lg:col-span-6 space-y-3.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Siap dipakai di jaringan kantor &amp; mudah diaudit.
            </h2>
            <p className="text-sm sm:text-[15.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Selain tampilan web yang nyaman di mode terang maupun gelap, SI-ARSIP menyediakan
              analitik bulanan, ekspor buku agenda, pencatatan riwayat aktivitas, serta dukungan
              akses jaringan lokal (LAN).
            </p>
          </div>
          <div className="lg:col-span-6 grid grid-cols-2 gap-3.5 text-xs">
            <div
              className="rounded-xl border p-4 sm:p-5 flex items-start gap-3"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <BarChart3 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              <div>
                <div className="font-semibold text-[13.5px]">Analitik Arsip</div>
                <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Tren bulanan &amp; rasio TTE
                </div>
              </div>
            </div>
            <div
              className="rounded-xl border p-4 sm:p-5 flex items-start gap-3"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <Printer className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              <div>
                <div className="font-semibold text-[13.5px]">Cetak Siap Pakai</div>
                <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Lembar disposisi &amp; agenda
                </div>
              </div>
            </div>
            <div
              className="rounded-xl border p-4 sm:p-5 flex items-start gap-3"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <Layers className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              <div>
                <div className="font-semibold text-[13.5px]">Label &amp; Filter</div>
                <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Tampilan tersimpan cepat
                </div>
              </div>
            </div>
            <div
              className="rounded-xl border p-4 sm:p-5 flex items-start gap-3"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <Wifi className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              <div>
                <div className="font-semibold text-[13.5px]">Akses WiFi (LAN)</div>
                <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Terhubung di kantor
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Footer */}
      <footer
        className="mt-auto border-t"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-9 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <div className="font-semibold text-sm sm:text-[15px]">
              SI-ARSIP — Sistem Informasi Pengarsipan Surat Operasional
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              © {new Date().getFullYear()} SI-ARSIP. Seluruh data arsip dikelola secara internal.
            </div>
          </div>
          <button
            type="button"
            onClick={onGoLogin}
            className="h-11 px-6 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2 transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            <span>Masuk Sekarang</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
