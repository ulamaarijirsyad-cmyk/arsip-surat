import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileSearch,
  FolderArchive,
  Inbox,
  Layers,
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

type NavSectionId = (typeof NAV_ITEMS)[number]['id'];

export const LandingHome: React.FC<LandingHomeProps> = ({
  onGoLogin,
  darkMode,
  onToggleDarkMode,
}) => {
  const [activeSection, setActiveSection] = useState<NavSectionId>('top');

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

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, id: NavSectionId) => {
    e.preventDefault();
    setActiveSection(id);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center shrink-0">
            <img
              src={darkMode ? '/siarsip-banner-dark.png' : '/siarsip-banner-light.png'}
              alt="SI-ARSIP"
              className="h-9 w-auto object-contain select-none"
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
                  className={`relative px-3.5 py-1.5 rounded-lg text-[13px] transition-all ${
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

      {/* Hero Section */}
      <section
        id="top"
        className="relative overflow-hidden border-b"
        style={{ borderColor: 'var(--border)' }}
      >
        {/* Subtle radial glow & dot grid */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 15% 20%, color-mix(in srgb, var(--brand) 16%, transparent) 0%, transparent 45%), radial-gradient(circle at 85% 30%, color-mix(in srgb, #38bdf8 14%, transparent) 0%, transparent 42%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none opacity-30"
          style={{
            backgroundImage: 'radial-gradient(var(--border-strong) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-5 space-y-6">
            <div
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold"
              style={{
                backgroundColor: 'var(--brand-soft)',
                borderColor: 'color-mix(in srgb, var(--brand) 30%, transparent)',
                color: 'var(--brand-text)',
              }}
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Sistem Informasi Pengarsipan Surat Operasional</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.15]">
              Kelola arsip surat lebih cepat, rapi, dan siap dilacak.
            </h1>

            <p className="text-[15.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Ubah tumpukan surat masuk, surat keluar, dan lampiran fisik menjadi arsip digital
              yang mudah dicari—lengkap dengan OCR otomatis, unggah massal, disposisi, dan label
              QR ISO dalam satu ruang kerja.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onGoLogin}
                className="h-11 px-6 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                <span>Masuk ke Aplikasi</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#alur"
                className="h-11 px-5 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 hover:bg-black/5 transition-colors"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text)',
                }}
              >
                Lihat Alur Kerja
              </a>
            </div>

            <div
              className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 text-xs font-medium border-t"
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

          {/* Right App Window Mockup */}
          <div className="lg:col-span-7">
            <div
              className="rounded-2xl border shadow-xl overflow-hidden"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              {/* Browser chrome */}
              <div
                className="h-9 px-3.5 border-b flex items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                </div>
                <div
                  className="text-[11px] font-mono px-3 py-0.5 rounded border truncate max-w-[260px]"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-muted)',
                  }}
                >
                  si-arsip · ruang-kerja-digital
                </div>
                <span className="w-10" />
              </div>

              {/* Mini App Topbar */}
              <div
                className="h-10 px-3 text-white flex items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                <span className="text-xs font-bold tracking-wide">SI-ARSIP</span>
                <div className="hidden sm:flex flex-1 max-w-[220px] h-6 px-2.5 rounded bg-black/20 border border-white/25 items-center text-[10px] text-white/80">
                  Cari nomor, perihal...
                </div>
                <span className="px-2 py-0.5 rounded bg-white/20 text-[10px] font-semibold">
                  + Unggah
                </span>
              </div>

              {/* Mini App Body */}
              <div className="grid grid-cols-12 min-h-[300px]">
                {/* Mini Sidebar */}
                <div
                  className="hidden sm:flex sm:col-span-3 flex-col gap-1.5 p-2.5 text-[10.5px]"
                  style={{ backgroundColor: 'var(--sidebar-bg)', color: 'var(--sidebar-text)' }}
                >
                  <div
                    className="px-2 py-1.5 rounded font-semibold text-white"
                    style={{ backgroundColor: 'color-mix(in srgb, var(--brand) 38%, transparent)' }}
                  >
                    Dasbor
                  </div>
                  <div className="px-2 py-1 opacity-75">Dokumen</div>
                  <div className="px-2 py-1 opacity-75 flex items-center justify-between">
                    <span>Disposisi</span>
                    <span className="px-1.5 rounded-full bg-white/10 text-[9px]">12</span>
                  </div>
                  <div className="px-2 py-1 opacity-75">Atribut</div>
                  <div className="px-2 py-1 opacity-75">Tasks</div>
                  <div className="px-2 py-1 opacity-75">Analitik</div>
                </div>

                {/* Mini Cards Grid */}
                <div className="col-span-12 sm:col-span-9 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Baru Ditambahkan</span>
                    <span
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--brand-soft)',
                        color: 'var(--brand-text)',
                      }}
                    >
                      OCR Aktif
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
                    {MOCK_CARDS.map((card) => (
                      <div
                        key={card.title}
                        className="rounded-lg border overflow-hidden flex flex-col"
                        style={{
                          backgroundColor: 'var(--surface-2)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <div
                          className="h-14 p-2 flex flex-col justify-between border-b relative"
                          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                        >
                          <span
                            className="self-end text-[8.5px] font-semibold px-1.5 py-0.5 rounded text-white"
                            style={{ backgroundColor: card.color }}
                          >
                            {card.tag}
                          </span>
                          <div className="space-y-1 pr-6">
                            <div
                              className="h-1.5 w-3/4 rounded"
                              style={{ backgroundColor: 'var(--border-strong)' }}
                            />
                            <div
                              className="h-1.5 w-1/2 rounded"
                              style={{ backgroundColor: 'var(--border)' }}
                            />
                          </div>
                        </div>
                        <div className="p-2">
                          <div
                            className="text-[10px] font-semibold truncate"
                            style={{ color: 'var(--brand-text)' }}
                          >
                            {card.title}
                          </div>
                          <div
                            className="text-[9px] truncate mt-0.5"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {card.sender}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Fitur Utama */}
      <section id="fitur" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-16 space-y-8">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Fitur Utama</h2>
          <p className="text-sm sm:text-[15px]" style={{ color: 'var(--text-muted)' }}>
            Dirancang khusus untuk kebutuhan administrasi persuratan operasional dari pencatatan hingga pelaporan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-xl border p-5 space-y-2.5 transition-colors hover:border-brand"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-[15px] font-semibold">{f.title}</h3>
                <p className="text-xs sm:text-[13.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Alur Kerja Arsip</h2>
            <p className="text-sm sm:text-[15px]" style={{ color: 'var(--text-muted)' }}>
              Empat langkah sederhana dari dokumen fisik menjadi arsip digital terindeks.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {WORKFLOW_STEPS.map((s) => (
              <div
                key={s.step}
                className="rounded-xl border p-5 space-y-2"
                style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <span
                  className="inline-block font-mono text-xs font-bold px-2 py-0.5 rounded"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
                >
                  {s.step}
                </span>
                <h3 className="text-[15px] font-semibold pt-1">{s.title}</h3>
                <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Keunggulan Ringkas */}
      <section id="keunggulan" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
        <div
          className="rounded-2xl border p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="lg:col-span-6 space-y-3">
            <h2 className="text-2xl font-bold tracking-tight">
              Siap dipakai di jaringan kantor &amp; mudah diaudit.
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Selain tampilan web yang nyaman di mode terang maupun gelap, SI-ARSIP menyediakan
              analitik bulanan, ekspor buku agenda, pencatatan riwayat aktivitas, serta dukungan
              akses jaringan lokal (LAN).
            </p>
          </div>
          <div className="lg:col-span-6 grid grid-cols-2 gap-3 text-xs">
            <div
              className="rounded-xl border p-4 flex items-start gap-3"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <BarChart3 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              <div>
                <div className="font-semibold text-[13px]">Analitik Arsip</div>
                <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Tren bulanan &amp; rasio TTE
                </div>
              </div>
            </div>
            <div
              className="rounded-xl border p-4 flex items-start gap-3"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <Printer className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              <div>
                <div className="font-semibold text-[13px]">Cetak Siap Pakai</div>
                <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Lembar disposisi &amp; agenda
                </div>
              </div>
            </div>
            <div
              className="rounded-xl border p-4 flex items-start gap-3"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <Layers className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              <div>
                <div className="font-semibold text-[13px]">Label &amp; Filter</div>
                <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Tampilan tersimpan cepat
                </div>
              </div>
            </div>
            <div
              className="rounded-xl border p-4 flex items-start gap-3"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <Wifi className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand)' }} />
              <div>
                <div className="font-semibold text-[13px]">Akses WiFi (LAN)</div>
                <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <div className="font-semibold text-sm">SI-ARSIP — Sistem Informasi Pengarsipan Surat Operasional</div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              © {new Date().getFullYear()} SI-ARSIP. Seluruh data arsip dikelola secara internal.
            </div>
          </div>
          <button
            type="button"
            onClick={onGoLogin}
            className="h-10 px-5 rounded-lg text-white text-sm font-semibold inline-flex items-center gap-2 transition-opacity hover:opacity-90"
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
