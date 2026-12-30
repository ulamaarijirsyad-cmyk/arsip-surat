import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DatabaseBackup,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Globe,
  History,
  Inbox,
  Layers,
  Mail,
  Moon,
  Palette,
  Printer,
  QrCode,
  ScanText,
  ShieldCheck,
  Sun,
  Upload,
  UserCheck,
  Users,
  Wifi,
  XCircle,
} from 'lucide-react';

interface LandingHomeProps {
  onGoLogin: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const HERO_HIGHLIGHTS = [
  { value: '1 = 1', label: 'Unggah Massal Otomatis', sub: 'Tiap file jadi satu surat' },
  { value: 'OCR', label: 'Ekstraksi PDF & Foto', sub: 'Nomor, tanggal & pengirim' },
  { value: 'QR ISO', label: 'Label Ordner Fisik', sub: 'ISO/IEC 18004 siap cetak' },
  { value: '2 Peran', label: 'Admin & Petugas', sub: 'Hak akses terpisah rapi' },
];

const BEFORE_ITEMS = [
  'Pencatatan surat masuk & keluar dilakukan manual di buku agenda terpisah.',
  'Pencarian nomor surat atau lampiran lama memakan waktu karena harus membuka map fisik satu per satu.',
  'Status disposisi dan tindak lanjut sulit dipantau saat berkas berpindah meja.',
  'Rekap laporan bulanan dan penelusuran riwayat perubahan data rawan terlewat.',
];

const AFTER_ITEMS = [
  'Unggah banyak berkas PDF/foto sekaligus—sistem memisahkan tiap file otomatis dan membaca metadata dengan OCR.',
  'Cari surat instan lewat Ctrl+K berdasarkan nomor, perihal, instansi pengirim, label, maupun tanggal.',
  'Alur disposisi terpantau dalam satu kotak masuk dengan status Belum Didisposisi, Diteruskan, hingga Selesai.',
  'Statistik real-time, ekspor Excel/CSV, buku agenda siap cetak, Audit Log, dan Backup Bulanan tersedia terpusat.',
];

const FEATURES = [
  {
    icon: Upload,
    title: 'Unggah Massal 1 File = 1 Surat',
    desc: 'Seret puluhan PDF atau foto surat sekaligus; sistem otomatis memisahkan tiap file menjadi satu arsip tersendiri tanpa pencampuran lampiran.',
  },
  {
    icon: ScanText,
    title: 'Ekstraksi OCR Otomatis',
    desc: 'Membaca nomor surat, tanggal, pengirim, perihal, dan kategori langsung dari teks PDF maupun hasil pindai gambar JPG/PNG.',
  },
  {
    icon: Inbox,
    title: 'Alur Disposisi Terpantau',
    desc: 'Catat instruksi pimpinan, pantau status tindak lanjut, dan lihat daftar surat yang menunggu disposisi dalam satu layar ringkas.',
  },
  {
    icon: QrCode,
    title: 'Label QR ISO & Buku Agenda',
    desc: 'Cetak stiker QR standar ISO/IEC 18004 untuk map/ordner fisik yang langsung membuka detail surat saat dipindai, plus cetak lembar disposisi.',
  },
  {
    icon: FileSearch,
    title: 'Pencarian Instan (Ctrl+K)',
    desc: 'Temukan arsip dalam hitungan detik berdasarkan nomor surat, perihal, instansi pengirim, kategori, rentang tanggal, atau status lampiran.',
  },
  {
    icon: ShieldCheck,
    title: 'Hak Akses Admin & Petugas',
    desc: 'Pemisahan peran yang jelas antara petugas pencatatan harian dan administrator pengelola pengguna, audit log, dan cadangan sistem.',
  },
  {
    icon: BarChart3,
    title: 'Analitik & Rasio TTE',
    desc: 'Pantau tren surat masuk dan keluar bulanan, distribusi kategori surat, serta rasio dokumen bertanda tangan elektronik (TTE).',
  },
  {
    icon: FileSpreadsheet,
    title: 'Ekspor Excel & Cetak Siap Pakai',
    desc: 'Unduh rekap arsip ke format Excel/CSV untuk pelaporan berkala dan cetak Buku Agenda maupun lembar disposisi resmi langsung dari aplikasi.',
  },
  {
    icon: DatabaseBackup,
    title: 'Sampah, Audit Log & Backup',
    desc: 'Dokumen yang dihapus tersimpan sementara di Sampah, setiap aktivitas tercatat di Audit Log, dan admin dapat menjalankan Backup Bulanan.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Unggah / Pindai Berkas',
    desc: 'Masukkan satu atau puluhan file PDF, JPG, atau PNG melalui menu Unggah Massal dari komputer maupun perangkat pemindai.',
  },
  {
    step: '02',
    title: 'Pembacaan Metadata OCR',
    desc: 'Sistem otomatis mengekstrak nomor surat, tanggal, pengirim, perihal, serta menyarankan kategori arsip secara cepat.',
  },
  {
    step: '03',
    title: 'Disposisi & Label Fisik',
    desc: 'Tambahkan catatan disposisi, label warna, lokasi ordner, dan cetak kode QR untuk memudahkan pelacakan arsip fisik.',
  },
  {
    step: '04',
    title: 'Cari, Laporkan & Backup',
    desc: 'Temukan surat kapan saja lewat pencarian instan, pantau grafik bulanan, ekspor laporan, dan simpan cadangan rutin.',
  },
];

const ROLE_PETUGAS = [
  'Akses Dasbor & ringkasan surat menunggu disposisi',
  'Unggah, lihat, cari, dan filter Dokumen arsip',
  'Kelola Kotak Masuk Disposisi & daftar Tasks',
  'Atur Label, Koresponden, Jenis Surat & Lokasi Ordner',
  'Gunakan Tampilan Disimpan & Share Links dokumen',
];

const ROLE_ADMIN = [
  'Seluruh akses yang dimiliki Petugas Arsip',
  'Kelola Pengguna (tambah, atur peran, nonaktifkan akun)',
  'Pantau Audit Log & riwayat aktivitas sistem',
  'Kelola Sampah (pulihkan atau hapus permanen)',
  'Backup Bulanan, Akses WiFi (LAN) & Pengaturan sistem',
  'Ekspor Excel, Cetak Buku Agenda & cetak massal Label QR',
];

const EXTRAS = [
  {
    icon: Wifi,
    title: 'Akses WiFi (LAN) Kantor',
    desc: 'Perangkat lain di jaringan lokal kantor bisa ikut membuka aplikasi dengan cepat tanpa instalasi tambahan.',
  },
  {
    icon: Palette,
    title: 'Warna Tema Kustom',
    desc: 'Pilih warna aksen favorit langsung dari Pengaturan dan seluruh antarmuka—termasuk animasi Beranda—menyesuaikan otomatis.',
  },
  {
    icon: Globe,
    title: 'Dwibahasa ID / EN',
    desc: 'Dukungan Bahasa Indonesia dan English di menu Pengaturan untuk kenyamanan tim lintas kebutuhan.',
  },
  {
    icon: Printer,
    title: 'Cetak Lembar Disposisi',
    desc: 'Format cetak rapi untuk lembar disposisi, buku agenda, serta label stiker QR siap tempel pada ordner.',
  },
  {
    icon: Layers,
    title: 'Tampilan Disimpan',
    desc: 'Simpan kombinasi filter favorit seperti Kotak Masuk Disposisi, Perlu Tindak Lanjut, atau Arsip Undangan.',
  },
  {
    icon: History,
    title: 'Mode Terang & Gelap',
    desc: 'Default terang yang bersih dan nyaman dibaca, dengan opsi Mode Gelap penuh yang dapat diganti satu klik.',
  },
];

const FAQS = [
  {
    q: 'Format berkas apa saja yang didukung SI-ARSIP?',
    a: 'Aplikasi mendukung dokumen PDF maupun foto hasil pindai berformat JPG dan PNG. Setiap file akan dibaca teksnya secara otomatis melalui OCR.',
  },
  {
    q: 'Bagaimana cara kerja fitur Unggah Massal 1 File = 1 Surat?',
    a: 'Saat kamu menyeret beberapa file sekaligus, sistem otomatis memisahkan tiap file menjadi satu entri arsip tersendiri sehingga data nomor surat, pengirim, dan lampiran tidak tercampur.',
  },
  {
    q: 'Apakah bisa dipakai bersamaan di jaringan kantor (LAN)?',
    a: 'Ya. Administrator dapat membuka menu Akses WiFi (LAN) di dalam aplikasi untuk melihat alamat akses lokal sehingga komputer lain dalam satu jaringan dapat terhubung.',
  },
  {
    q: 'Apa perbedaan utama antara akun Petugas dan Admin?',
    a: 'Petugas fokus pada pencatatan harian seperti mengelola dokumen, disposisi, atribut, tasks, dan share links. Admin memiliki akses penuh termasuk kelola pengguna, Audit Log, Sampah, Backup Bulanan, Ekspor Excel, Buku Agenda, Label QR, dan Pengaturan.',
  },
  {
    q: 'Apakah data arsip aman jika ada surat yang terhapus tidak sengaja?',
    a: 'Surat yang dihapus dari daftar utama masuk terlebih dahulu ke menu Sampah sehingga Administrator masih bisa memeriksa riwayatnya melalui Audit Log dan mengelolanya dengan aman.',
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
  { id: 'tentang', label: 'Tentang' },
  { id: 'fitur', label: 'Fitur' },
  { id: 'alur', label: 'Alur Kerja' },
  { id: 'peran', label: 'Peran' },
  { id: 'faq', label: 'FAQ' },
] as const;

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

const FLOAT_SEEDS: FloatSeed[] = [
  { id: 1, kind: 'mail', xPct: 0.04, yPct: 0.14, size: 46, vx: 0.28, vy: 0.16, rot: -10, vRot: 0.14, opacity: 0.65 },
  { id: 2, kind: 'bubble', xPct: 0.14, yPct: 0.07, size: 22, vx: -0.22, vy: 0.26, rot: 0, vRot: 0, opacity: 0.48 },
  { id: 3, kind: 'file', xPct: 0.93, yPct: 0.15, size: 48, vx: -0.25, vy: 0.18, rot: 12, vRot: -0.16, opacity: 0.64 },
  { id: 4, kind: 'bubble', xPct: 0.84, yPct: 0.08, size: 30, vx: 0.2, vy: 0.24, rot: 0, vRot: 0, opacity: 0.4 },
  { id: 5, kind: 'qr', xPct: 0.48, yPct: 0.11, size: 42, vx: 0.3, vy: -0.18, rot: 6, vRot: 0.18, opacity: 0.56 },
  { id: 6, kind: 'bubble', xPct: 0.03, yPct: 0.56, size: 36, vx: 0.24, vy: -0.22, rot: 0, vRot: 0, opacity: 0.38 },
  { id: 7, kind: 'inbox', xPct: 0.07, yPct: 0.84, size: 44, vx: 0.26, vy: -0.2, rot: -8, vRot: 0.12, opacity: 0.62 },
  { id: 8, kind: 'bubble', xPct: 0.25, yPct: 0.9, size: 18, vx: -0.28, vy: -0.24, rot: 0, vRot: 0, opacity: 0.45 },
  { id: 9, kind: 'check', xPct: 0.43, yPct: 0.86, size: 38, vx: 0.22, vy: -0.25, rot: -6, vRot: -0.14, opacity: 0.54 },
  { id: 10, kind: 'mail', xPct: 0.95, yPct: 0.58, size: 44, vx: -0.28, vy: -0.18, rot: 14, vRot: -0.15, opacity: 0.62 },
  { id: 11, kind: 'bubble', xPct: 0.89, yPct: 0.82, size: 28, vx: -0.2, vy: -0.26, rot: 0, vRot: 0, opacity: 0.42 },
  { id: 12, kind: 'bubble', xPct: 0.62, yPct: 0.16, size: 16, vx: -0.25, vy: 0.22, rot: 0, vRot: 0, opacity: 0.48 },
  { id: 13, kind: 'file', xPct: 0.74, yPct: 0.88, size: 40, vx: -0.22, vy: -0.18, rot: -12, vRot: 0.14, opacity: 0.54 },
  { id: 14, kind: 'bubble', xPct: 0.34, yPct: 0.2, size: 24, vx: 0.24, vy: 0.2, rot: 0, vRot: 0, opacity: 0.38 },
  { id: 15, kind: 'bubble', xPct: 0.96, yPct: 0.36, size: 20, vx: -0.24, vy: 0.22, rot: 0, vRot: 0, opacity: 0.44 },
  { id: 16, kind: 'bubble', xPct: 0.02, yPct: 0.34, size: 16, vx: 0.22, vy: 0.2, rot: 0, vRot: 0, opacity: 0.48 },
];

interface LiquidBlob {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  r: number;
  targetR: number;
  wobblePhase: number;
  wobbleSpeed: number;
  hueShift: number;
}

interface LiquidDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  follow?: boolean;
}

interface LiquidRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [2, 132, 199];
}

export const LandingHome: React.FC<LandingHomeProps> = ({
  onGoLogin,
  darkMode,
  onToggleDarkMode,
}) => {
  const [activeSection, setActiveSection] = useState<NavSectionId>('top');
  const [slideIdx, setSlideIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [openFaq, setOpenFaq] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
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
  const pointerRef = useRef<{
    x: number;
    y: number;
    prevX: number;
    prevY: number;
    active: boolean;
    down: boolean;
  }>({
    x: -9999,
    y: -9999,
    prevX: -9999,
    prevY: -9999,
    active: false,
    down: false,
  });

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
        current = 'faq';
      }
      setActiveSection(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Full-viewport interactive Blue Liquid + Floating Mail/Bubbles engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const getBrandRgb = (): [number, number, number] => {
      const val = getComputedStyle(document.documentElement).getPropertyValue('--brand');
      return parseHexRgb(val || '#0284c7');
    };

    let brandRgb = getBrandRgb();
    let frameCount = 0;

    // Ambient morphing liquid blobs distributed softly across the entire viewport
    const blobs: LiquidBlob[] = [
      { x: width * 0.14, y: height * 0.22, vx: 0.45, vy: 0.28, baseVx: 0.45, baseVy: 0.28, r: 170, targetR: 170, wobblePhase: 0.2, wobbleSpeed: 0.022, hueShift: 0 },
      { x: width * 0.84, y: height * 0.24, vx: -0.38, vy: 0.34, baseVx: -0.38, baseVy: 0.34, r: 185, targetR: 185, wobblePhase: 1.5, wobbleSpeed: 0.019, hueShift: 1 },
      { x: width * 0.48, y: height * 0.68, vx: 0.32, vy: -0.36, baseVx: 0.32, baseVy: -0.36, r: 160, targetR: 160, wobblePhase: 2.8, wobbleSpeed: 0.024, hueShift: 2 },
      { x: width * 0.18, y: height * 0.78, vx: 0.36, vy: -0.24, baseVx: 0.36, baseVy: -0.24, r: 135, targetR: 135, wobblePhase: 4.1, wobbleSpeed: 0.021, hueShift: 1 },
      { x: width * 0.88, y: height * 0.76, vx: -0.42, vy: -0.28, baseVx: -0.42, baseVy: -0.28, r: 150, targetR: 150, wobblePhase: 5.0, wobbleSpeed: 0.02, hueShift: 0 },
    ];

    let drops: LiquidDrop[] = [];
    let ripples: LiquidRipple[] = [];

    physicsRef.current = FLOAT_SEEDS.map((s) => ({
      x: s.xPct * width,
      y: s.yPct * height,
      vx: s.vx,
      vy: s.vy,
      baseVx: s.vx,
      baseVy: s.vy,
      rot: s.rot,
      vRot: s.vRot,
      size: s.size,
    }));

    const spawnBurstDrops = (cx: number, cy: number, count: number, speedMult = 1) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
        const speed = (2.1 + Math.random() * 4.4) * speedMult;
        drops.push({
          x: cx + Math.cos(angle) * (6 + Math.random() * 10),
          y: cy + Math.sin(angle) * (6 + Math.random() * 10),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: 8 + Math.random() * 18,
          life: 0,
          maxLife: 42 + Math.random() * 34,
        });
      }
      if (drops.length > 140) {
        drops = drops.slice(drops.length - 140);
      }
      ripples.push({
        x: cx,
        y: cy,
        r: 12,
        maxR: 115 + Math.random() * 60,
        alpha: 0.55,
      });
    };

    const spawnFollowDrop = (cx: number, cy: number, dx: number, dy: number) => {
      drops.push({
        x: cx + (Math.random() - 0.5) * 14,
        y: cy + (Math.random() - 0.5) * 14,
        vx: dx * 0.14 + (Math.random() - 0.5) * 0.9,
        vy: dy * 0.14 + (Math.random() - 0.5) * 0.9,
        r: 18 + Math.random() * 20,
        life: 0,
        maxLife: 48 + Math.random() * 26,
        follow: true,
      });
      if (drops.length > 160) {
        drops = drops.slice(drops.length - 160);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const ptr = pointerRef.current;
      const dx = ptr.active ? e.clientX - ptr.x : 0;
      const dy = ptr.active ? e.clientY - ptr.y : 0;
      ptr.prevX = ptr.x;
      ptr.prevY = ptr.y;
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      ptr.active = true;

      if (ptr.down) {
        spawnFollowDrop(e.clientX, e.clientY, dx, dy);
      } else if (Math.hypot(dx, dy) > 10 && Math.random() < 0.45) {
        drops.push({
          x: e.clientX + (Math.random() - 0.5) * 12,
          y: e.clientY + (Math.random() - 0.5) * 12,
          vx: -dx * 0.08 + (Math.random() - 0.5) * 1.4,
          vy: -dy * 0.08 + (Math.random() - 0.5) * 1.4,
          r: 6 + Math.random() * 11,
          life: 0,
          maxLife: 30 + Math.random() * 20,
        });
      }
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
      pointerRef.current.down = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a, input, select, textarea, [data-no-burst="true"]')) {
        return;
      }
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      pointerRef.current.active = true;
      pointerRef.current.down = true;

      spawnBurstDrops(e.clientX, e.clientY, 14, 1.0);

      for (const p of physicsRef.current) {
        const dx = p.x - e.clientX;
        const dy = p.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist < 290) {
          const safeDist = Math.max(dist, 8);
          const impulse = ((290 - dist) / 290) * 5.6;
          p.vx += (dx / safeDist) * impulse;
          p.vy += (dy / safeDist) * impulse;
          p.vRot += (Math.random() - 0.5) * 0.45;
        }
      }

      for (const b of blobs) {
        const dx = b.x - e.clientX;
        const dy = b.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist < b.r + 170) {
          const safeDist = Math.max(dist, 12);
          const push = ((b.r + 170 - dist) / (b.r + 170)) * 4.8;
          b.vx += (dx / safeDist) * push;
          b.vy += (dy / safeDist) * push;
          b.r = Math.max(b.targetR * 0.72, b.r * 0.86);
        }
      }
    };

    const onPointerUp = () => {
      if (pointerRef.current.down) {
        spawnBurstDrops(pointerRef.current.x, pointerRef.current.y, 8, 0.78);
      }
      pointerRef.current.down = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);

    const drawLiquidBlob = (
      x: number,
      y: number,
      r: number,
      phase: number,
      alpha: number,
      rgb: [number, number, number]
    ) => {
      const [cr, cg, cb] = rgb;
      ctx.beginPath();
      const points = 24;
      for (let i = 0; i <= points; i++) {
        const a = (i / points) * Math.PI * 2;
        const wobble =
          Math.sin(a * 3 + phase) * 0.08 +
          Math.cos(a * 2 - phase * 1.2) * 0.06;
        const rr = r * (1 + wobble);
        const px = x + Math.cos(a) * rr;
        const py = y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const grad = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.08, x, y, r * 1.15);
      grad.addColorStop(0, `rgba(${Math.min(255, cr + 70)}, ${Math.min(255, cg + 60)}, ${Math.min(255, cb + 40)}, ${alpha})`);
      grad.addColorStop(0.58, `rgba(${cr}, ${cg}, ${cb}, ${alpha * 0.72})`);
      grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
      ctx.fillStyle = grad;
      ctx.fill();
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const followOrb = { x: width * 0.5, y: height * 0.5, r: 0, phase: 0 };

    const tick = () => {
      frameCount++;
      if (frameCount % 60 === 0) {
        brandRgb = getBrandRgb();
      }
      const [cr, cg, cb] = brandRgb;
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

      ctx.clearRect(0, 0, width, height);

      const ptr = pointerRef.current;

      for (const b of blobs) {
        b.wobblePhase += b.wobbleSpeed;

        if (!prefersReduced) {
          if (ptr.active && !ptr.down) {
            const dx = b.x - ptr.x;
            const dy = b.y - ptr.y;
            const dist = Math.hypot(dx, dy);
            const triggerDist = b.r + 95;
            if (dist > 0.1 && dist < triggerDist) {
              const push = ((triggerDist - dist) / triggerDist) * 0.35;
              b.vx += (dx / dist) * push;
              b.vy += (dy / dist) * push;
            }
          } else if (ptr.down) {
            const dx = ptr.x - b.x;
            const dy = ptr.y - b.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 20 && dist < 420) {
              const pull = ((420 - dist) / 420) * 0.22;
              b.vx += (dx / dist) * pull;
              b.vy += (dy / dist) * pull;
            }
          }

          b.vx += (b.baseVx - b.vx) * 0.014;
          b.vy += (b.baseVy - b.vy) * 0.014;
          b.r += (b.targetR - b.r) * 0.035;

          b.x += b.vx;
          b.y += b.vy;

          const pad = -b.r * 0.25;
          if (b.x < pad) {
            b.x = pad;
            b.vx = Math.abs(b.vx);
            b.baseVx = Math.abs(b.baseVx);
          } else if (b.x > width - pad) {
            b.x = width - pad;
            b.vx = -Math.abs(b.vx);
            b.baseVx = -Math.abs(b.baseVx);
          }
          if (b.y < pad) {
            b.y = pad;
            b.vy = Math.abs(b.vy);
            b.baseVy = Math.abs(b.baseVy);
          } else if (b.y > height - pad) {
            b.y = height - pad;
            b.vy = -Math.abs(b.vy);
            b.baseVy = -Math.abs(b.baseVy);
          }
        }

        const tint: [number, number, number] =
          b.hueShift === 0
            ? [cr, cg, cb]
            : b.hueShift === 1
            ? [Math.min(255, cr + 54), Math.min(255, cg + 57), Math.min(255, cb + 49)]
            : [Math.max(0, cr - 10), Math.min(255, cg + 35), Math.min(255, cb + 45)];

        drawLiquidBlob(b.x, b.y, b.r, b.wobblePhase, isDark ? 0.26 : 0.22, tint);
      }

      followOrb.phase += 0.09;
      if (ptr.down) {
        followOrb.x += (ptr.x - followOrb.x) * 0.22;
        followOrb.y += (ptr.y - followOrb.y) * 0.22;
        followOrb.r += (58 - followOrb.r) * 0.18;
      } else {
        followOrb.r += (0 - followOrb.r) * 0.12;
      }
      if (followOrb.r > 2) {
        drawLiquidBlob(followOrb.x, followOrb.y, followOrb.r, followOrb.phase, isDark ? 0.45 : 0.36, [cr, cg, cb]);
      }

      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life++;
        if (d.life >= d.maxLife) {
          drops.splice(i, 1);
          continue;
        }
        if (ptr.down && d.follow) {
          d.vx += (ptr.x - d.x) * 0.008;
          d.vy += (ptr.y - d.y) * 0.008;
        }
        d.vx *= 0.945;
        d.vy *= 0.945;
        d.x += d.vx;
        d.y += d.vy;

        const t = d.life / d.maxLife;
        const alpha = (1 - t) * (isDark ? 0.5 : 0.4);
        const radius = d.r * (1 - t * 0.45);

        const grad = ctx.createRadialGradient(d.x - radius * 0.25, d.y - radius * 0.25, 1, d.x, d.y, radius);
        grad.addColorStop(0, `rgba(${Math.min(255, cr + 90)}, ${Math.min(255, cg + 80)}, 255, ${alpha})`);
        grad.addColorStop(0.65, `rgba(${cr}, ${cg}, ${cb}, ${alpha * 0.85})`);
        grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
        ctx.beginPath();
        ctx.arc(d.x, d.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += (rp.maxR - rp.r) * 0.12;
        rp.alpha *= 0.91;
        if (rp.alpha < 0.02) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${rp.alpha})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (!prefersReduced) {
        for (let i = 0; i < physicsRef.current.length; i++) {
          const p = physicsRef.current[i];

          if (ptr.active) {
            const dx = ptr.down ? ptr.x - p.x : p.x - ptr.x;
            const dy = ptr.down ? ptr.y - p.y : p.y - ptr.y;
            const dist = Math.hypot(dx, dy);
            const range = ptr.down ? 240 : 135;
            if (dist > 0.1 && dist < range) {
              const force = ((range - dist) / range) * (ptr.down ? 0.18 : 0.42);
              p.vx += (dx / dist) * force;
              p.vy += (dy / dist) * force;
            }
          }

          p.vx += (p.baseVx - p.vx) * 0.015;
          p.vy += (p.baseVy - p.vy) * 0.015;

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
          } else if (p.x > width - pad) {
            p.x = width - pad;
            p.vx = -Math.abs(p.vx);
            p.baseVx = -Math.abs(p.baseVx);
          }
          if (p.y < pad) {
            p.y = pad;
            p.vy = Math.abs(p.vy);
            p.baseVy = Math.abs(p.baseVy);
          } else if (p.y > height - pad) {
            p.y = height - pad;
            p.vy = -Math.abs(p.vy);
            p.baseVy = -Math.abs(p.baseVy);
          }

          const el = itemRefs.current[i];
          if (el) {
            el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${p.rot.toFixed(1)}deg)`;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('mouseleave', onPointerLeave);
    };
  }, []);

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

  // Shared seamless glass panel style so content blends naturally into the blue liquid canvas
  const glassSurface: React.CSSProperties = {
    backgroundColor: darkMode
      ? 'color-mix(in srgb, var(--surface) 44%, transparent)'
      : 'color-mix(in srgb, var(--surface) 48%, transparent)',
    borderColor: 'color-mix(in srgb, var(--brand) 16%, var(--border))',
  };

  return (
    <div
      className="relative min-h-screen flex flex-col overflow-x-clip"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      {/* GLOBAL FULL-PAGE INTERACTIVE LIQUID BLUE & FLOATING MAIL LAYER */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'radial-gradient(var(--border-strong) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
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
                  ? 'color-mix(in srgb, var(--brand) 14%, transparent)'
                  : 'color-mix(in srgb, var(--surface) 60%, transparent)',
                borderColor: isBubble
                  ? 'color-mix(in srgb, var(--brand) 32%, transparent)'
                  : 'color-mix(in srgb, var(--brand) 28%, var(--border))',
                color: 'var(--brand)',
              }}
            >
              {!isBubble && renderFloatIcon(s.kind)}
            </div>
          );
        })}
      </div>

      {/* Navbar */}
      <header
        className="sticky top-0 z-40 h-[62px] border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 76%, transparent)',
          borderColor: 'color-mix(in srgb, var(--border) 70%, transparent)',
        }}
      >
        <div className="max-w-[1440px] mx-auto h-full px-5 sm:px-8 lg:px-10 flex items-center justify-between gap-4">
          <a href="#top" onClick={(e) => handleNavClick(e, 'top')} className="flex items-center shrink-0">
            <img
              src={darkMode ? '/siarsip-banner-dark.png' : '/siarsip-banner-light.png'}
              alt="SI-ARSIP"
              className="h-9 lg:h-10 w-auto object-contain select-none"
            />
          </a>

          <nav
            className="hidden md:flex items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--surface-2) 65%, transparent)',
              borderColor: 'color-mix(in srgb, var(--border) 75%, transparent)',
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

      {/* Full-Viewport Hero Section (No Marquee Ticker) */}
      <section
        id="top"
        className="relative z-10 min-h-[calc(100vh-62px)] flex flex-col justify-center"
      >
        <div className="max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-10 lg:py-14 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left Hero Copy */}
            <div className="lg:col-span-5 space-y-6 lg:space-y-7">
              <div
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-[13px] font-semibold backdrop-blur-sm"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--brand-soft) 80%, transparent)',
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
                QR ISO dalam satu ruang kerja terpusat.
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
                  href="#tentang"
                  onClick={(e) => handleNavClick(e, 'tentang')}
                  className="h-12 px-6 rounded-xl border text-[15px] font-semibold inline-flex items-center gap-2 hover:bg-black/5 transition-colors backdrop-blur-sm"
                  style={{
                    ...glassSurface,
                    color: 'var(--text)',
                  }}
                >
                  Pelajari Lebih Lanjut
                </a>
              </div>

              <div
                className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-4 text-[13.5px] font-medium border-t"
                style={{ borderColor: 'color-mix(in srgb, var(--brand) 18%, var(--border))', color: 'var(--text-muted)' }}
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

            {/* Right App Window Mockup — Auto-Sliding Carousel */}
            <div
              data-no-burst="true"
              className="lg:col-span-7"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
            >
              <div
                className="rounded-2xl border shadow-2xl overflow-hidden backdrop-blur-sm"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--brand) 22%, var(--border-strong))',
                }}
              >
                {/* Browser chrome */}
                <div
                  className="h-10 px-4 border-b flex items-center justify-between gap-3"
                  style={{ backgroundColor: 'color-mix(in srgb, var(--surface-2) 90%, transparent)', borderColor: 'var(--border)' }}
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

                  <div className="col-span-12 sm:col-span-9 overflow-hidden relative">
                    <div
                      className="flex h-full transition-transform duration-500 ease-out"
                      style={{
                        width: `${MOCK_SLIDES.length * 100}%`,
                        transform: `translateX(-${(slideIdx * 100) / MOCK_SLIDES.length}%)`,
                      }}
                    >
                      {/* Slide 1: Dasbor */}
                      <div className="p-4 space-y-3 shrink-0" style={{ width: `${100 / MOCK_SLIDES.length}%` }}>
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
                      <div className="p-4 space-y-3 shrink-0" style={{ width: `${100 / MOCK_SLIDES.length}%` }}>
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
                      <div className="p-4 space-y-3 shrink-0" style={{ width: `${100 / MOCK_SLIDES.length}%` }}>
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
                      <div className="p-4 space-y-3 shrink-0" style={{ width: `${100 / MOCK_SLIDES.length}%` }}>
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
                  style={{ backgroundColor: 'color-mix(in srgb, var(--surface-2) 90%, transparent)', borderColor: 'var(--border)' }}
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

          {/* Seamless Hero Highlight Strip (open hairline layout, blended with liquid background) */}
          <div
            className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-8 border-t"
            style={{ borderColor: 'color-mix(in srgb, var(--brand) 18%, var(--border))' }}
          >
            {HERO_HIGHLIGHTS.map((h) => (
              <div key={h.label} className="space-y-0.5">
                <div
                  className="text-2xl sm:text-3xl font-extrabold tracking-tight"
                  style={{ color: 'var(--brand-text)' }}
                >
                  {h.value}
                </div>
                <div className="text-sm font-semibold">{h.label}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {h.sub}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tentang & Perbandingan Sebelum / Sesudah (Seamless Blended Layout) */}
      <section
        id="tentang"
        className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-16 lg:py-24 space-y-10 border-t"
        style={{ borderColor: 'color-mix(in srgb, var(--brand) 14%, var(--border))' }}
      >
        <div className="max-w-3xl space-y-3">
          <div
            className="text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: 'var(--brand-text)' }}
          >
            Pengenalan SI-ARSIP
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-tight leading-tight">
            Dirancang agar pencatatan surat harian terasa ringan, rapi, dan mudah diaudit.
          </h2>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            <strong>SI-ARSIP (Sistem Informasi Pengarsipan Surat Operasional)</strong> menyatukan
            seluruh proses administrasi persuratan—mulai dari unggah berkas, pembacaan otomatis
            dengan OCR, pengelompokan label &amp; ordner, disposisi pimpinan, hingga pelaporan dan
            pencadangan rutin dalam satu antarmuka web modern.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* Sebelum */}
          <div
            data-no-burst="true"
            className="rounded-2xl border p-6 sm:p-8 space-y-4 backdrop-blur-md"
            style={glassSurface}
          >
            <div className="flex items-center gap-2.5">
              <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
              <h3 className="text-lg font-bold">Sebelum Menggunakan SI-ARSIP</h3>
            </div>
            <ul className="space-y-3 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {BEFORE_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-2 w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Sesudah */}
          <div
            data-no-burst="true"
            className="rounded-2xl border p-6 sm:p-8 space-y-4 backdrop-blur-md"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--brand) 7%, transparent)',
              borderColor: 'color-mix(in srgb, var(--brand) 30%, var(--border))',
            }}
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'var(--brand)' }} />
              <h3 className="text-lg font-bold">Dengan SI-ARSIP</h3>
            </div>
            <ul className="space-y-3 text-sm leading-relaxed">
              {AFTER_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span
                    className="mt-2 w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: 'var(--brand)' }}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Fitur Utama (Open Seamless Grid — no heavy white boxes) */}
      <section
        id="fitur"
        className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-16 lg:py-24 space-y-10 border-t"
        style={{ borderColor: 'color-mix(in srgb, var(--brand) 14%, var(--border))' }}
      >
        <div className="max-w-2xl space-y-2.5">
          <div
            className="text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: 'var(--brand-text)' }}
          >
            Fitur Utama
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-tight">
            Semua kebutuhan arsip surat dalam satu aplikasi.
          </h2>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            Dibangun untuk mendukung alur kerja operasional dari pencatatan surat masuk hingga
            pelaporan dan pengarsipan fisik.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-9">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="pt-5 border-t space-y-2.5 transition-colors"
                style={{ borderColor: 'color-mix(in srgb, var(--brand) 18%, var(--border))' }}
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center backdrop-blur-xs"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--brand) 12%, transparent)',
                    color: 'var(--brand)',
                  }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold pt-1">{f.title}</h3>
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
        className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-16 lg:py-24 space-y-10 border-t"
        style={{ borderColor: 'color-mix(in srgb, var(--brand) 14%, var(--border))' }}
      >
        <div className="max-w-2xl space-y-2.5">
          <div
            className="text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: 'var(--brand-text)' }}
          >
            Alur Kerja
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-tight">
            Empat langkah sederhana dari berkas fisik ke arsip digital.
          </h2>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            Setiap tahap dirancang ringkas agar tidak membebani rutinitas pencatatan harian.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          {WORKFLOW_STEPS.map((s) => (
            <div
              key={s.step}
              data-no-burst="true"
              className="rounded-2xl border p-6 space-y-3 backdrop-blur-md"
              style={glassSurface}
            >
              <span
                className="inline-block font-mono text-xs font-bold px-2.5 py-1 rounded-md"
                style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }}
              >
                LANGKAH {s.step}
              </span>
              <h3 className="text-base font-bold pt-1">{s.title}</h3>
              <p className="text-[13.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {s.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Pembagian Peran: Petugas & Admin */}
      <section
        id="peran"
        className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-16 lg:py-24 space-y-10 border-t"
        style={{ borderColor: 'color-mix(in srgb, var(--brand) 14%, var(--border))' }}
      >
        <div className="max-w-2xl space-y-2.5">
          <div
            className="text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: 'var(--brand-text)' }}
          >
            Hak Akses Pengguna
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-tight">
            Pemisahan peran yang jelas antara Petugas &amp; Administrator.
          </h2>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            Menjaga kerapian kerja sekaligus melindungi pengaturan sensitif, riwayat audit, dan
            cadangan data.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* Petugas */}
          <div
            data-no-burst="true"
            className="rounded-2xl border p-6 sm:p-8 space-y-5 backdrop-blur-md"
            style={glassSurface}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: 'color-mix(in srgb, var(--brand) 14%, transparent)', color: 'var(--brand)' }}
              >
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold">Petugas Arsip</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Operasional pencatatan &amp; tindak lanjut harian
                </p>
              </div>
            </div>
            <ul className="space-y-2.5 text-sm">
              {ROLE_PETUGAS.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--brand)' }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Administrator */}
          <div
            data-no-burst="true"
            className="rounded-2xl border p-6 sm:p-8 space-y-5 backdrop-blur-md"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--brand) 7%, transparent)',
              borderColor: 'color-mix(in srgb, var(--brand) 32%, var(--border))',
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold">Administrator</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Pengelolaan penuh, audit, backup &amp; jaringan kantor
                </p>
              </div>
            </div>
            <ul className="space-y-2.5 text-sm">
              {ROLE_ADMIN.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--brand)' }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Keunggulan Tambahan (Open blended items) */}
      <section
        id="keunggulan"
        className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-16 lg:py-24 space-y-10 border-t"
        style={{ borderColor: 'color-mix(in srgb, var(--brand) 14%, var(--border))' }}
      >
        <div className="max-w-2xl space-y-2.5">
          <div
            className="text-xs font-bold uppercase tracking-[0.12em]"
            style={{ color: 'var(--brand-text)' }}
          >
            Keunggulan Tambahan
          </div>
          <h2 className="text-2xl sm:text-3xl lg:text-[36px] font-bold tracking-tight">
            Siap dipakai di jaringan kantor &amp; nyaman setiap hari.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
          {EXTRAS.map((e) => {
            const Icon = e.icon;
            return (
              <div key={e.title} className="flex items-start gap-3.5">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--brand) 12%, transparent)',
                    color: 'var(--brand)',
                  }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-[15px] font-bold">{e.title}</h3>
                  <p className="text-[13.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {e.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ Accordion */}
      <section
        id="faq"
        className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 py-16 lg:py-24 border-t"
        style={{ borderColor: 'color-mix(in srgb, var(--brand) 14%, var(--border))' }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          <div className="lg:col-span-4 space-y-3">
            <div
              className="text-xs font-bold uppercase tracking-[0.12em]"
              style={{ color: 'var(--brand-text)' }}
            >
              Pertanyaan Umum
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Yang sering ditanyakan tentang SI-ARSIP.
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Ringkasan cepat mengenai format berkas, unggah massal, hak akses, dan penggunaan di
              jaringan lokal kantor.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y" style={{ borderColor: 'color-mix(in srgb, var(--brand) 18%, var(--border))' }}>
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="py-4 first:pt-0"
                  style={{ borderColor: 'color-mix(in srgb, var(--brand) 18%, var(--border))' }}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left py-1.5 group"
                  >
                    <span className="text-[15px] sm:text-base font-semibold group-hover:opacity-85 transition-opacity">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      style={{ color: 'var(--brand)' }}
                    />
                  </button>
                  {isOpen && (
                    <p
                      className="text-sm leading-relaxed pt-2 pb-1 pr-6"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner (Blended into canvas) */}
      <section
        className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-10 pb-16 lg:pb-20"
      >
        <div
          data-no-burst="true"
          className="rounded-2xl border p-8 sm:p-10 lg:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--brand) 9%, transparent)',
            borderColor: 'color-mix(in srgb, var(--brand) 28%, var(--border))',
          }}
        >
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Siap merapikan arsip surat operasional hari ini?
            </h2>
            <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
              Masuk ke SI-ARSIP untuk mulai mengunggah dokumen, memantau disposisi, dan mencetak
              label QR ordner fisik.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoLogin}
            className="h-12 px-7 rounded-xl text-white text-[15px] font-semibold inline-flex items-center gap-2 shadow-md transition-opacity hover:opacity-90 shrink-0"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            <span>Masuk Sekarang</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Seamless Footer */}
      <footer
        className="relative z-10 mt-auto border-t backdrop-blur-sm"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 60%, transparent)',
          borderColor: 'color-mix(in srgb, var(--brand) 14%, var(--border))',
        }}
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <div className="font-semibold text-sm sm:text-[15px]">
              SI-ARSIP — Sistem Informasi Pengarsipan Surat Operasional
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              © {new Date().getFullYear()} SI-ARSIP. Seluruh data arsip dikelola secara internal.
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => handleNavClick(e, item.id)}
                className="hover:opacity-100 opacity-80 transition-opacity"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};
