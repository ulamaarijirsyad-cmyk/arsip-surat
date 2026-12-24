export type DateFormatMode = 'short' | 'medium' | 'long';
export type DocViewMode = 'table' | 'grid' | 'detail';
export type AppLanguage = 'id' | 'en';

export interface AppSettings {
  brandColor: string;
  darkMode: boolean;
  dateFormat: DateFormatMode;
  language: AppLanguage;
  slimSidebar: boolean;
  autoRefreshTasks: boolean;
  showSavedViewsInSidebar: boolean;
  showShareLinksInSidebar: boolean;
  enableOcrOnUpload: boolean;
}

export interface TagItem {
  id: string;
  nama: string;
  warna: string;
  pencocokan: 'Otomatis' | 'Tidak ada';
}

export interface SavedViewItem {
  id: string;
  title: string;
  filterKategori?: string;
  filterTag?: string;
  filterStatus?: 'pending_disposisi' | 'non_tte' | '';
  defaultMode: DocViewMode;
}

export interface ShareLinkItem {
  id: string;
  suratKey: string;
  label: string;
  slug: string;
  expiry: '7 hari' | '30 hari' | 'Permanen';
  akses: 'Hanya Lihat' | 'Lihat & Unduh';
  createdAt: string;
  hits: number;
}

export interface TaskLogItem {
  id: string;
  nama: string;
  tipe: 'OCR & Indeks' | 'Arsip PDF' | 'Ekspor';
  sumber: 'Unggah Web' | 'Sistem';
  status: 'in_progress' | 'done' | 'failed';
  keterangan: string;
  ownerUsername: string;
  createdAt: string;
}

export interface TrashRecord {
  id: string;
  suratId: string;
  jenis: 'masuk' | 'keluar';
  nomorSurat: string;
  perihal: string;
  instansi: string;
  deletedAt: string;
}

export const THEME_PRESETS = [
  '#0284c7',
  '#0ea5e9',
  '#1d4ed8',
  '#0f766e',
  '#7c3aed',
  '#b45309',
  '#be123c',
  '#334155',
];

export const DEFAULT_SETTINGS: AppSettings = {
  brandColor: '#0284c7',
  darkMode: false,
  dateFormat: 'medium',
  language: 'id',
  slimSidebar: false,
  autoRefreshTasks: true,
  showSavedViewsInSidebar: true,
  showShareLinksInSidebar: true,
  enableOcrOnUpload: true,
};

export const DEFAULT_TAGS: TagItem[] = [
  { id: 'tag-disposisi', nama: 'Disposisi', warna: '#d97706', pencocokan: 'Otomatis' },
  { id: 'tag-penting', nama: 'Penting', warna: '#cf222e', pencocokan: 'Otomatis' },
  { id: 'tag-undangan', nama: 'Undangan', warna: '#0969da', pencocokan: 'Otomatis' },
  { id: 'tag-laporan', nama: 'Laporan', warna: '#0f766e', pencocokan: 'Otomatis' },
  { id: 'tag-arsip', nama: 'Arsip', warna: '#57606a', pencocokan: 'Tidak ada' },
];

export const DEFAULT_SAVED_VIEWS: SavedViewItem[] = [
  {
    id: 'disposisi',
    title: 'Kotak Masuk Disposisi',
    filterStatus: 'pending_disposisi',
    defaultMode: 'detail',
  },
  {
    id: 'penting',
    title: 'Perlu Tindak Lanjut',
    filterTag: 'Penting',
    defaultMode: 'list' as unknown as DocViewMode,
  },
  {
    id: 'undangan',
    title: 'Arsip Undangan',
    filterKategori: 'Undangan',
    defaultMode: 'grid',
  },
].map((v) => ({
  ...v,
  defaultMode: (v.defaultMode as string) === 'list' ? 'table' : v.defaultMode,
}));

const K_SETTINGS = 'siarsip_v16_settings';
const K_TAGS = 'siarsip_v16_tags';
const K_TAG_MAP = 'siarsip_v16_surat_tags';
const K_SHARES = 'siarsip_v16_share_links';
const K_TASKS = 'siarsip_v16_tasks';
const K_TRASH = 'siarsip_v16_trash';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSettings(): AppSettings {
  const saved = readJson<Partial<AppSettings>>(K_SETTINGS, {});
  // Migrasi otomatis tema lama (#17541f hijau) ke biru muda (#0284c7)
  if (saved.brandColor && saved.brandColor.toLowerCase() === '#17541f') {
    saved.brandColor = '#0284c7';
  }
  return { ...DEFAULT_SETTINGS, ...saved };
}

export function saveSettings(next: AppSettings): void {
  writeJson(K_SETTINGS, next);
}

export function applySettingsToDocument(s: AppSettings): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', s.darkMode ? 'dark' : 'light');
  root.lang = s.language === 'en' ? 'en' : 'id';
  root.style.setProperty('--brand', s.brandColor || '#0284c7');
  root.style.setProperty('--brand-hover', `color-mix(in srgb, ${s.brandColor || '#0284c7'} 85%, #000)`);
  root.style.setProperty(
    '--brand-soft',
    s.darkMode
      ? `color-mix(in srgb, ${s.brandColor || '#0284c7'} 24%, transparent)`
      : `color-mix(in srgb, ${s.brandColor || '#0284c7'} 11%, #ffffff)`
  );
  root.style.setProperty(
    '--brand-text',
    s.darkMode
      ? `color-mix(in srgb, ${s.brandColor || '#0284c7'} 48%, #ffffff)`
      : s.brandColor || '#0284c7'
  );
}

export function formatTanggalId(
  iso: string,
  mode: DateFormatMode = 'medium',
  lang: AppLanguage = 'id'
): string {
  if (!iso) return '-';
  const clean = iso.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  const mi = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
  const di = parseInt(d, 10);
  const blnShort =
    lang === 'en'
      ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const blnLong =
    lang === 'en'
      ? [
          'January', 'February', 'March', 'April', 'May', 'June',
          'July', 'August', 'September', 'October', 'November', 'December',
        ]
      : [
          'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
          'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
        ];
  if (mode === 'short') return `${d}/${m}/${y.slice(2)}`;
  if (mode === 'long') return `${di} ${blnLong[mi]} ${y}`;
  return `${di} ${blnShort[mi]} ${y}`;
}

export function loadTags(): TagItem[] {
  const list = readJson<TagItem[]>(K_TAGS, DEFAULT_TAGS);
  return list.length > 0 ? list : DEFAULT_TAGS;
}

export function saveTags(tags: TagItem[]): void {
  writeJson(K_TAGS, tags);
}

export function loadSuratTagMap(): Record<string, string[]> {
  return readJson<Record<string, string[]>>(K_TAG_MAP, {});
}

export function saveSuratTagMap(map: Record<string, string[]>): void {
  writeJson(K_TAG_MAP, map);
}

export function loadShareLinks(): ShareLinkItem[] {
  return readJson<ShareLinkItem[]>(K_SHARES, []);
}

export function saveShareLinks(items: ShareLinkItem[]): void {
  writeJson(K_SHARES, items);
}

export function loadTasks(): TaskLogItem[] {
  return readJson<TaskLogItem[]>(K_TASKS, [
    {
      id: 'init-1',
      nama: 'Sistem OCR PDF & Gambar Siap',
      tipe: 'OCR & Indeks',
      sumber: 'Sistem',
      status: 'done',
      keterangan: 'Ekstraksi otomatis aktif pada form Pencatatan Surat',
      ownerUsername: 'admin',
      createdAt: new Date().toISOString(),
    },
  ]);
}

export function saveTasks(items: TaskLogItem[]): void {
  writeJson(K_TASKS, items);
}

export function appendTask(task: Omit<TaskLogItem, 'id' | 'createdAt'>): TaskLogItem[] {
  const list = loadTasks();
  const next: TaskLogItem[] = [
    {
      ...task,
      id: `tsk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    },
    ...list,
  ].slice(0, 100);
  saveTasks(next);
  return next;
}

export function loadTrash(): TrashRecord[] {
  return readJson<TrashRecord[]>(K_TRASH, []);
}

export function saveTrash(items: TrashRecord[]): void {
  writeJson(K_TRASH, items);
}
