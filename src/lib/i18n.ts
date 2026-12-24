import type { AppLanguage } from './paperless';

export interface UiCopy {
  // Common
  save: string;
  resetDefault: string;
  reset: string;
  random: string;
  showAll: string;
  adminOnly: string;

  // Topbar
  openMenu: string;
  searchPlaceholder: string;
  upload: string;
  lanAccess: string;
  pendingNotification: (count: number) => string;
  noNotification: string;
  lightMode: string;
  darkMode: string;
  settings: string;
  signOut: string;

  // Sidebar
  navDashboard: string;
  navDocuments: string;
  navSavedViews: string;
  navManage: string;
  navAttributes: string;
  navTags: string;
  navCorrespondents: string;
  navDocTypes: string;
  navStoragePaths: string;
  navShareLinks: string;
  navTasks: string;
  navAnalytics: string;
  navExecutiveDashboard: string;
  navAdministration: string;
  navUsers: string;
  navAuditLog: string;
  navTrash: string;
  navMonthlyBackup: string;
  navLanWifi: string;
  expandSidebar: string;
  collapseSidebar: string;
  savedViewTitles: Record<string, string>;

  // Dashboard
  dashboardTitle: string;
  dashboardGreeting: (name: string) => string;
  exportExcel: string;
  printAgenda: string;
  pendingTableTitle: string;
  colTitle: string;
  colDate: string;
  colTags: string;
  colCorrespondent: string;
  colStatus: string;
  statusPending: string;
  recentlyAdded: string;
  noDocsYet: string;
  printQrLabel: string;
  detailPreview: string;
  viewAttachment: string;
  dispositionInbox: string;
  noPendingDisposition: string;
  uploadDocument: string;
  uploadBulkHint: string;
  statistics: string;
  pendingDisposition: string;
  totalDocuments: string;
  outgoingNonTte: string;
  incoming: string;
  outgoing: string;

  // Settings
  settingsTitle: string;
  tabGeneral: string;
  tabDocuments: string;
  tabAccess: string;
  tabNotifications: string;
  sectionAppearance: string;
  languageLabel: string;
  languageHint: string;
  dateFormatLabel: string;
  dateShort: string;
  dateMedium: string;
  dateLong: string;
  sidebarLabel: string;
  slimSidebarLabel: string;
  visibleMenus: string;
  displayModeLabel: string;
  enableDarkMode: string;
  themeColorLabel: string;
  sectionQueue: string;
  autoRefreshTasksLabel: string;
  logOcrTasksLabel: string;
  docTabHeading: string;
  docTabP1: string;
  docTabP2: string;
  accessTabHeading: string;
  accessStaffLabel: string;
  accessStaffDesc: string;
  accessAdminLabel: string;
  accessAdminDesc: string;
  notifTabHeading: string;
  notifTabP1: string;
  notifTabP2: string;
  settingsSavedFlash: string;
}

export const UI_COPY: Record<AppLanguage, UiCopy> = {
  id: {
    save: 'Simpan',
    resetDefault: 'Reset Default',
    reset: 'Reset',
    random: 'Acak',
    showAll: 'Tampilkan semua',
    adminOnly: 'Khusus Admin',

    openMenu: 'Buka menu',
    searchPlaceholder: 'Cari nomor surat, perihal, instansi...',
    upload: 'Unggah',
    lanAccess: 'Akses WiFi Kantor (LAN)',
    pendingNotification: (count) => `${count} surat menunggu disposisi`,
    noNotification: 'Tidak ada notifikasi baru',
    lightMode: 'Mode Terang',
    darkMode: 'Mode Gelap',
    settings: 'Pengaturan',
    signOut: 'Keluar',

    navDashboard: 'Dasbor',
    navDocuments: 'Dokumen',
    navSavedViews: 'Tampilan Disimpan',
    navManage: 'Kelola',
    navAttributes: 'Atribut',
    navTags: 'Label',
    navCorrespondents: 'Koresponden',
    navDocTypes: 'Jenis Surat',
    navStoragePaths: 'Lokasi Ordner',
    navShareLinks: 'Share Links',
    navTasks: 'Tasks',
    navAnalytics: 'Analitik',
    navExecutiveDashboard: 'Dashboard Pimpinan',
    navAdministration: 'Administrasi',
    navUsers: 'Kelola Pengguna',
    navAuditLog: 'Audit Log',
    navTrash: 'Sampah',
    navMonthlyBackup: 'Backup Bulanan',
    navLanWifi: 'Akses WiFi (LAN)',
    expandSidebar: 'Perluas sidebar',
    collapseSidebar: 'Ciutkan sidebar',
    savedViewTitles: {
      disposisi: 'Kotak Masuk Disposisi',
      penting: 'Perlu Tindak Lanjut',
      undangan: 'Arsip Undangan',
    },

    dashboardTitle: 'Dasbor',
    dashboardGreeting: (name) => `Halo ${name}, selamat datang ke SI-ARSIP`,
    exportExcel: 'Ekspor Excel',
    printAgenda: 'Cetak Buku Agenda',
    pendingTableTitle: 'Perlu Disposisi',
    colTitle: 'Judul',
    colDate: 'Tanggal',
    colTags: 'Label',
    colCorrespondent: 'Koresponden',
    colStatus: 'Status',
    statusPending: 'Belum Didisposisi',
    recentlyAdded: 'Baru Ditambahkan',
    noDocsYet: 'Belum ada dokumen arsip.',
    printQrLabel: 'Cetak Label QR',
    detailPreview: 'Detail & Pratinjau',
    viewAttachment: 'Lihat Lampiran',
    dispositionInbox: 'Kotak Masuk Disposisi',
    noPendingDisposition: 'Tidak ada surat masuk yang menunggu disposisi.',
    uploadDocument: 'Unggah dokumen',
    uploadBulkHint: 'atau klik untuk unggah massal OCR',
    statistics: 'Statistik',
    pendingDisposition: 'Surat menunggu disposisi',
    totalDocuments: 'Total dokumen',
    outgoingNonTte: 'Surat keluar Non-TTE',
    incoming: 'Masuk',
    outgoing: 'Keluar',

    settingsTitle: 'Pengaturan',
    tabGeneral: 'Umum',
    tabDocuments: 'Dokumen',
    tabAccess: 'Akses',
    tabNotifications: 'Notifikasi',
    sectionAppearance: 'Tampilan',
    languageLabel: 'Bahasa',
    languageHint: 'Pilih bahasa antarmuka aplikasi.',
    dateFormatLabel: 'Format tanggal',
    dateShort: 'Pendek: 20/12/26',
    dateMedium: 'Sedang: 20 Des 2026',
    dateLong: 'Panjang: 20 Desember 2026',
    sidebarLabel: 'Bilah samping',
    slimSidebarLabel: 'Gunakan bilah samping ramping (ikon saja)',
    visibleMenus: 'Menu yang ditampilkan:',
    displayModeLabel: 'Mode tampilan',
    enableDarkMode: 'Aktifkan mode gelap',
    themeColorLabel: 'Warna Tema',
    sectionQueue: 'Antrean & Pemrosesan',
    autoRefreshTasksLabel: 'Aktifkan muat ulang otomatis pada halaman Tasks',
    logOcrTasksLabel: 'Catat hasil pembacaan OCR otomatis ke halaman Tasks',
    docTabHeading: 'Pengarsipan & OCR',
    docTabP1:
      'Ekstraksi teks PDF (text-layer) dan pemindaian gambar JPG/PNG menggunakan Tesseract OCR aktif pada form Pencatatan Surat Masuk dan Surat Keluar.',
    docTabP2:
      'Label QR Ordner menggunakan standar ISO/IEC 18004 dan tetap dilindungi autentikasi login saat dipindai.',
    accessTabHeading: 'Hak Akses Peran',
    accessStaffLabel: 'Petugas & Admin:',
    accessStaffDesc:
      'Dasbor, Dokumen, Tampilan Disimpan, Atribut (Label, Koresponden, Jenis Surat, Lokasi Ordner), Share Links, Tasks, dan Analitik.',
    accessAdminLabel: 'Khusus Admin:',
    accessAdminDesc:
      'Kelola Pengguna, Audit Log, Sampah, Backup Bulanan, Akses WiFi (LAN), Ekspor Excel, Cetak Buku Agenda, Label QR, dan Pengaturan Sistem.',
    notifTabHeading: 'Notifikasi Sistem',
    notifTabP1:
      'Lonceng di header menampilkan indikator otomatis apabila terdapat surat masuk yang masih menunggu disposisi.',
    notifTabP2:
      'Pengingat backup bulanan tampil pada menu Backup Bulanan (khusus Admin) hingga ekspor arsip bulan berjalan selesai dilakukan.',
    settingsSavedFlash: 'Pengaturan tampilan berhasil disimpan.',
  },
  en: {
    save: 'Save',
    resetDefault: 'Reset Default',
    reset: 'Reset',
    random: 'Random',
    showAll: 'Show all',
    adminOnly: 'Admin only',

    openMenu: 'Open menu',
    searchPlaceholder: 'Search letter number, subject, sender...',
    upload: 'Upload',
    lanAccess: 'Office WiFi Access (LAN)',
    pendingNotification: (count) => `${count} letter(s) awaiting disposition`,
    noNotification: 'No new notifications',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    settings: 'Settings',
    signOut: 'Sign Out',

    navDashboard: 'Dashboard',
    navDocuments: 'Documents',
    navSavedViews: 'Saved Views',
    navManage: 'Manage',
    navAttributes: 'Attributes',
    navTags: 'Tags',
    navCorrespondents: 'Correspondents',
    navDocTypes: 'Document Types',
    navStoragePaths: 'Storage Paths',
    navShareLinks: 'Share Links',
    navTasks: 'Tasks',
    navAnalytics: 'Analytics',
    navExecutiveDashboard: 'Executive Dashboard',
    navAdministration: 'Administration',
    navUsers: 'Users',
    navAuditLog: 'Audit Log',
    navTrash: 'Trash',
    navMonthlyBackup: 'Monthly Backup',
    navLanWifi: 'WiFi Access (LAN)',
    expandSidebar: 'Expand sidebar',
    collapseSidebar: 'Collapse sidebar',
    savedViewTitles: {
      disposisi: 'Disposition Inbox',
      penting: 'Needs Follow-Up',
      undangan: 'Invitation Archive',
    },

    dashboardTitle: 'Dashboard',
    dashboardGreeting: (name) => `Hello ${name}, welcome to SI-ARSIP`,
    exportExcel: 'Export Excel',
    printAgenda: 'Print Logbook',
    pendingTableTitle: 'Awaiting Disposition',
    colTitle: 'Title',
    colDate: 'Date',
    colTags: 'Tags',
    colCorrespondent: 'Correspondent',
    colStatus: 'Status',
    statusPending: 'Pending Disposition',
    recentlyAdded: 'Recently Added',
    noDocsYet: 'No archived documents yet.',
    printQrLabel: 'Print QR Label',
    detailPreview: 'Details & Preview',
    viewAttachment: 'View Attachment',
    dispositionInbox: 'Disposition Inbox',
    noPendingDisposition: 'No incoming letters awaiting disposition.',
    uploadDocument: 'Upload document',
    uploadBulkHint: 'or click for bulk OCR upload',
    statistics: 'Statistics',
    pendingDisposition: 'Awaiting disposition',
    totalDocuments: 'Total documents',
    outgoingNonTte: 'Outgoing Non-TTE',
    incoming: 'Incoming',
    outgoing: 'Outgoing',

    settingsTitle: 'Settings',
    tabGeneral: 'General',
    tabDocuments: 'Documents',
    tabAccess: 'Access',
    tabNotifications: 'Notifications',
    sectionAppearance: 'Appearance',
    languageLabel: 'Language',
    languageHint: 'Choose the interface language.',
    dateFormatLabel: 'Date format',
    dateShort: 'Short: 20/12/26',
    dateMedium: 'Medium: 20 Dec 2026',
    dateLong: 'Long: 20 December 2026',
    sidebarLabel: 'Sidebar',
    slimSidebarLabel: 'Use slim sidebar (icons only)',
    visibleMenus: 'Visible menu sections:',
    displayModeLabel: 'Display mode',
    enableDarkMode: 'Enable dark mode',
    themeColorLabel: 'Theme Color',
    sectionQueue: 'Queue & Processing',
    autoRefreshTasksLabel: 'Enable auto-refresh on Tasks page',
    logOcrTasksLabel: 'Log automatic OCR scans to Tasks page',
    docTabHeading: 'Archiving & OCR',
    docTabP1:
      'PDF text-layer extraction and JPG/PNG scanning using Tesseract OCR are active on the Incoming and Outgoing Letter forms.',
    docTabP2:
      'Binder QR labels follow the ISO/IEC 18004 standard and remain protected behind login authentication when scanned.',
    accessTabHeading: 'Role Permissions',
    accessStaffLabel: 'Staff & Admin:',
    accessStaffDesc:
      'Dashboard, Documents, Saved Views, Attributes (Tags, Correspondents, Document Types, Storage Paths), Share Links, Tasks, and Analytics.',
    accessAdminLabel: 'Admin Only:',
    accessAdminDesc:
      'Users, Audit Log, Trash, Monthly Backup, WiFi Access (LAN), Export Excel, Print Logbook, QR Labels, and System Settings.',
    notifTabHeading: 'System Notifications',
    notifTabP1:
      'The header bell shows an automatic indicator when incoming letters are awaiting disposition.',
    notifTabP2:
      'The monthly backup reminder appears on the Monthly Backup menu (Admin only) until the current month export is completed.',
    settingsSavedFlash: 'Display settings saved successfully.',
  },
};

export function getUiCopy(lang?: AppLanguage): UiCopy {
  return UI_COPY[lang === 'en' ? 'en' : 'id'];
}
