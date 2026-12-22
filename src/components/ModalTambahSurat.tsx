import React, { useEffect, useState, useRef } from 'react';
import { 
  X, 
  Upload, 
  FileText, 
  Calendar, 
  Inbox, 
  Send, 
  Check, 
  Paperclip, 
  Image as ImageIcon,
  AlertCircle,
  HelpCircle,
  Loader2,
  Sparkles
} from 'lucide-react';
import { JenisSurat, KategoriSurat, SuratItem, TipeTandaTangan, LampiranDokumen } from '../types';
import { formatUkuranFile, validasiFileLampiran } from '../lib/documents';
import { extractSuratMetadataFromFile } from '../lib/ocrHelper';

interface ModalTambahSuratProps {
  isOpen: boolean;
  onClose: () => void;
  defaultJenis: JenisSurat;
  items: SuratItem[];
  /**
   * Simpan surat. Surat masuk dikirim ke API oleh App (boleh berupa
   * Promise; error DILEMPAR agar pesannya tampil di modal, bukan crash).
   */
  onSave: (newItem: SuratItem) => void | Promise<void>;
  /**
   * Mode Ubah: Surat Masuk dari API yang dimuat ke form (null = mode tambah).
   * Form memuat nilai tersimpan; lampiran TIDAK dikelola di sini.
   */
  editItem: SuratItem | null;
  /**
   * Kirim perubahan saat mode Ubah (PUT /api/surat-masuk/:id — full-replace,
   * tidak membuat surat baru). Error DILEMPAR seperti onSave.
   */
  onUbah: (editedItem: SuratItem) => void | Promise<void>;
  /** Pindah ke modal Unggah Massal (1 file = 1 surat) jika user memilih >= 2 file. */
  onSwitchToBatch?: (files: File[], targetJenis: JenisSurat) => void;
}

export const ModalTambahSurat: React.FC<ModalTambahSuratProps> = ({
  isOpen,
  onClose,
  defaultJenis,
  items,
  onSave,
  editItem,
  onUbah,
  onSwitchToBatch
}) => {
  // Semua hook dideklarasikan SEBELUM conditional return (aturan React Hooks).
  const [jenis, setJenis] = useState<JenisSurat>(defaultJenis);
  
  // Calculate recommended agenda number
  const nextAgendaIndex = items.filter(i => i.jenis === jenis).length + 1;
  const initialAgenda = jenis === 'masuk' 
    ? `AGD-M-2026-${String(nextAgendaIndex + 84).padStart(3, '0')}`
    : `AGD-K-2026-${String(nextAgendaIndex + 41).padStart(3, '0')}`;

  const todayStr = new Date().toISOString().slice(0, 10);

  const [nomorAgenda, setNomorAgenda] = useState(initialAgenda);
  const [nomorSurat, setNomorSurat] = useState('');
  const [tanggalSurat, setTanggalSurat] = useState(todayStr);
  const [tanggalCatat, setTanggalCatat] = useState(todayStr);
  const [asalPengirim, setAsalPengirim] = useState('');
  const [tujuanSurat, setTujuanSurat] = useState('');
  const [perihal, setPerihal] = useState('');
  const [ringkasanIsi, setRingkasanIsi] = useState('');
  const [kategori, setKategori] = useState<KategoriSurat>('Undangan');
  const [tipeTandaTangan, setTipeTandaTangan] = useState<TipeTandaTangan>('Manual / Basah');
  const [penandatangan, setPenandatangan] = useState('');
  const [lokasiFisikBuku, setLokasiFisikBuku] = useState('');
  const [instruksiDisposisi, setInstruksiDisposisi] = useState('');
  // Sifat surat — wajib diisi untuk surat masuk (kolom NOT NULL di API).
  const [sifatSurat, setSifatSurat] = useState<'Biasa' | 'Penting' | 'Segera'>('Biasa');

  // Uploaded files
  const [lampiranList, setLampiranList] = useState<LampiranDokumen[]>([]);
  // Pesan validasi awal pemilihan file (tipe/ukuran) — server tetap final.
  const [fileError, setFileError] = useState('');
  const [ocrNotice, setOcrNotice] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  // Default TRUE: kalau user memilih >= 2 file di form ini, jangan diam-diam digabung jadi 1 surat.
  const [mergeAsSingleLetter, setMergeAsSingleLetter] = useState(false);
  const keepOpenRef = useRef(false);

  // Status penyimpanan (mencegah double-submit & menampilkan error API).
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Guard SINKRON: state React baru ter-commit setelah handler selesai,
  // sehingga klik ganda dalam satu task JS yang sama diblokir oleh ref ini.
  const savingRef = useRef(false);

  const isEditMode = Boolean(editItem);

  // Jenis yang dibuka pada bukaan SEBELUMNYA — untuk membedakan placeholder
  // yang perlu disamakan dengan jenis baru vs draft ketikan pengguna.
  const lastOpenJenisRef = useRef<JenisSurat | null>(null);

  /**
   * Sinkronkan tab/jenis dengan defaultJenis SETIAP KALI modal dibuka.
   * Penyebab bug "+ Surat Keluar": useState(defaultJenis) hanya membaca
   * nilai saat MOUNT PERTAMA, padahal komponen ini tidak pernah unmount —
   * perubahan defaultJenis ketika dibuka tidak pernah mengubah state jenis.
   * Bila jenis bukaan berbeda dari bukaan sebelumnya, placeholder asal/
   * tujuan disamakan persis seperti perilaku tombol switch tab; bila jenis
   * sama, draft ketikan pengguna TIDAK disentuh (perilaku lama dipertahankan).
   */
  const resetFormFields = (targetJenis: JenisSurat) => {
    const idx = items.filter((i) => i.jenis === targetJenis).length + 1;
    setNomorAgenda(
      targetJenis === 'masuk'
        ? `AGD-M-2026-${String(idx + 84).padStart(3, '0')}`
        : `AGD-K-2026-${String(idx + 41).padStart(3, '0')}`
    );
    setNomorSurat('');
    setTanggalSurat(todayStr);
    setTanggalCatat(todayStr);
    setAsalPengirim('');
    setTujuanSurat('');
    setPerihal('');
    setRingkasanIsi('');
    setKategori('Undangan');
    setTipeTandaTangan('Manual / Basah');
    setPenandatangan('');
    setLokasiFisikBuku('');
    setInstruksiDisposisi('');
    setSifatSurat('Biasa');
    setLampiranList([]);
    setMergeAsSingleLetter(false);
    setFileError('');
    setOcrNotice('');
    setSaveError('');
  };

  useEffect(() => {
    if (!isOpen || editItem) return; // mode Ubah ditangani efek prefill di bawah
    setJenis(defaultJenis);
    resetFormFields(defaultJenis);
    lastOpenJenisRef.current = defaultJenis;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultJenis, editItem]);

  /**
   * Mode Ubah: muat nilai surat TERSIMPAN ke form setiap kali modal dibuka
   * (deps id + isOpen — tidak dipanggil ulang saat mengetik). Mode tambah
   * tidak disentuh (perilaku lama dipertahankan). Berlaku untuk surat masuk
   * maupun keluar (endpoint PUT mengikuti jenis surat).
   */
  useEffect(() => {
    if (!isOpen || !editItem) return;
    setJenis(editItem.jenis);
    if (editItem.nomorAgenda) setNomorAgenda(editItem.nomorAgenda);
    setNomorSurat(editItem.nomorSurat);
    setTanggalSurat(editItem.tanggalSurat);
    setTanggalCatat(editItem.tanggalDiterimaAtauKirim);
    // "Bagian pembuat" surat keluar tidak ada di schema API → isi default
    // form (catatan gap, sama seperti kolom tujuan pada surat masuk).
    setAsalPengirim(editItem.asalPengirim || '');
    // Tujuan masuk tidak ada di schema API → default form; tujuan keluar
    // (tujuan_instansi) PERSISTEN → muat nilai tersimpan.
    setTujuanSurat(editItem.tujuanSurat || '');
    setPerihal(editItem.perihal);
    setRingkasanIsi(editItem.ringkasanIsi);
    setKategori(editItem.kategori);
    setSifatSurat(
      editItem.sifatSurat === 'Penting' || editItem.sifatSurat === 'Segera'
        ? editItem.sifatSurat
        : 'Biasa'
    );
    // Keluar: TTE & penandatangan adalah field form yang dikelola di sini.
    setTipeTandaTangan(
      editItem.tipeTandaTangan === 'TTE (Elektronik)' ? 'TTE (Elektronik)' : 'Manual / Basah'
    );
    setPenandatangan(editItem.penandatangan || '');
    setLokasiFisikBuku(editItem.lokasiFisikBuku || '');
    setInstruksiDisposisi('');
    setLampiranList([]); // lampiran dikelola di modal detail (bukan di sini)
    setFileError('');
    setSaveError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editItem]);

  if (!isOpen) return null;

  const processFiles = async (files: FileList | File[]) => {
    const picked = Array.from(files);
    if (picked.length === 0) return;

    const validNew: LampiranDokumen[] = [];
    const errors: string[] = [];

    picked.forEach((file, idx) => {
      const galat = validasiFileLampiran(file);
      if (galat) {
        errors.push(`${file.name}: ${galat}`);
        return;
      }
      const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
      validNew.push({
        id: `att-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        namaFile: file.name,
        ukuran: formatUkuranFile(file.size),
        tipe: isPdf ? 'pdf' : 'gambar',
        url: '',
        tanggalUpload: todayStr,
        file
      });
    });

    setFileError(errors.length > 0 ? errors.join(' | ') : '');
    if (validNew.length === 0) return;

    setLampiranList((prev) => [...prev, ...validNew]);

    // Jalankan ekstrak OCR pada berkas valid pertama jika kolom utama masih kosong
    const firstFile = validNew[0].file;
    if (firstFile) {
      try {
        const extracted = await extractSuratMetadataFromFile(firstFile, (msg) => setOcrNotice(msg));
        if (extracted.nomorSurat && !nomorSurat) setNomorSurat(extracted.nomorSurat);
        if (extracted.tanggalSurat) setTanggalSurat(extracted.tanggalSurat);
        if (extracted.perihal && !perihal) setPerihal(extracted.perihal);
        if (extracted.asalPengirim && !asalPengirim) setAsalPengirim(extracted.asalPengirim);
        if (extracted.kategori) setKategori(extracted.kategori);
        if (extracted.ringkasan && !ringkasanIsi) setRingkasanIsi(extracted.ringkasan);
        setOcrNotice(
          validNew.length > 1
            ? `${validNew.length} berkas siap diunggah. ${extracted.note}`
            : extracted.note
        );
      } catch {
        setOcrNotice(`${validNew.length} berkas siap diunggah.`);
      }
    }
  };

  const handleFileDrop = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await processFiles(files);
    }
    e.target.value = '';
  };

  const handleZoneDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processFiles(e.dataTransfer.files);
    }
  };

  /**
   * Tutup modal sambil membuang staging lampiran — mencegah berkas lama
   * tidak sengaja terunggah ke surat berikutnya yang dibuka.
   */
  const handleClose = () => {
    resetFormFields(defaultJenis);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || savingRef.current) return;

    // Jika user memilih >= 2 file dan belum memilih gabung, otomatis arahkan ke Unggah Massal (1 file = 1 surat).
    if (!isEditMode && lampiranList.length >= 2 && onSwitchToBatch && !mergeAsSingleLetter) {
      const files = lampiranList
        .map((l) => l.file)
        .filter((f): f is File => f instanceof File);
      if (files.length >= 2) {
        handleClose();
        onSwitchToBatch(files, jenis);
        return;
      }
    }

    if (!nomorSurat.trim() || !perihal.trim()) {
      alert('Mohon isi Nomor Surat dan Perihal terlebih dahulu.');
      return;
    }

    const newItem: SuratItem = {
      id: `${jenis === 'masuk' ? 'SM' : 'SK'}-${Date.now()}`,
      jenis,
      nomorSurat: nomorSurat.trim(),
      nomorAgenda: nomorAgenda.trim(),
      tanggalSurat,
      tanggalDiterimaAtauKirim: tanggalCatat,
      asalPengirim: asalPengirim.trim() || (jenis === 'masuk' ? 'Eksternal' : 'Internal Kantor'),
      tujuanSurat: tujuanSurat.trim() || (jenis === 'masuk' ? 'Kepala Kantor' : 'Eksternal'),
      perihal: perihal.trim(),
      ringkasanIsi: ringkasanIsi.trim() || perihal.trim(),
      kategori,
      sifatSurat,
      tipeTandaTangan: jenis === 'keluar' ? tipeTandaTangan : undefined,
      penandatangan: jenis === 'keluar' ? penandatangan : undefined,
      statusDisposisi: jenis === 'masuk' ? (instruksiDisposisi ? 'Diteruskan ke Seksi/Staf' : 'Belum Didisposisi') : undefined,
      sumberAsal: jenis === 'keluar' && tipeTandaTangan === 'Manual / Basah' ? 'Manual Bagian' : 'SRIKANDI (Disalin)',
      lokasiFisikBuku,
      // Kedua jenis kini tersimpan lewat API (masuk & keluar).
      apiSource: true,
      disposisi: jenis === 'masuk' && instruksiDisposisi ? [
        {
          id: `disp-${Date.now()}`,
          dari: 'Bpk. Rudito (Kepala)',
          kepada: tujuanSurat,
          instruksi: instruksiDisposisi,
          tanggal: `${todayStr} 08:30`,
          sudahDibaca: false
        }
      ] : [],
      // Daftar berkas asli menunggu diunggah App SETELAH surat tersimpan
      // (bukan data palsu; server adalah sumber kebenaran).
      lampiran: lampiranList
    };

    // App mengirim ke API (POST saat tambah, PUT saat ubah) — bila gagal,
    // error dilempar ke sini agar ditampilkan sebagai pesan ramah di modal.
    try {
      savingRef.current = true;
      setIsSaving(true);
      setSaveError('');
      if (isEditMode && editItem) {
        // MODE UBAH: kirim ke PUT per jenis (surat-masuk / surat-keluar) —
        // TIDAK membuat surat baru. Masuk: form tak punya input penandatangan
        // → nilai tersimpan dipertahankan (PUT full-replace). Keluar: form
        // mengelola penandatangan → pakai nilai hasil edit.
        await onUbah({
          ...newItem,
          id: editItem.id,
          jenis: editItem.jenis,
          apiSource: true,
          penandatangan: newItem.penandatangan ?? editItem.penandatangan
        });
      } else {
        await onSave(newItem);
      }
      if (keepOpenRef.current && !isEditMode) {
        keepOpenRef.current = false;
        setNomorSurat('');
        setPerihal('');
        setRingkasanIsi('');
        setInstruksiDisposisi('');
        setLampiranList([]);
        setFileError('');
        setOcrNotice('Tersimpan! Silakan lanjut input arsip surat berikutnya.');
        const matchNum = /^(.*?)(\d+)$/.exec(nomorAgenda.trim());
        if (matchNum) {
          const nextNum = String(Number(matchNum[2]) + 1).padStart(matchNum[2].length, '0');
          setNomorAgenda(`${matchNum[1]}${nextNum}`);
        }
      } else {
        handleClose();
      }
    } catch (err) {
      setSaveError(err instanceof Error && err.message ? err.message : 'Gagal menyimpan. Silakan coba lagi.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header Modal */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-white ${
              jenis === 'masuk' ? 'bg-blue-600' : 'bg-indigo-600'
            }`}>
              {jenis === 'masuk' ? <Inbox className="w-5 h-5" /> : <Send className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isEditMode
                  ? `Ubah Surat ${jenis === 'masuk' ? 'Masuk' : 'Keluar'}`
                  : `Pencatatan ${jenis === 'masuk' ? 'Surat Masuk' : 'Surat Keluar (Non-TTE / TTE)'}`}
              </h2>

            </div>
          </div>
          <button 
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        {ocrNotice && (
          <div className="mx-6 mt-4 px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
            <span>{ocrNotice}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs text-slate-700">
          
          {/* Switch Jenis Surat (tidak ditampilkan saat mode Ubah —
              perubahan jenis tidak didukung endpoint PUT) */}
          {!isEditMode && (
          <div className="flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setJenis('masuk');
                lastOpenJenisRef.current = 'masuk';
                setAsalPengirim('');
                setTujuanSurat('');
                // Staging lampiran tidak boleh bercampur antar jenis surat.
                setLampiranList([]);
                setFileError('');
              }}
              className={`flex-1 py-1.5 rounded-md font-semibold text-xs flex items-center justify-center gap-2 transition-all ${
                jenis === 'masuk' ? 'bg-white text-brand shadow-xs' : 'text-slate-600'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              Surat Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setJenis('keluar');
                lastOpenJenisRef.current = 'keluar';
                setAsalPengirim('');
                setTujuanSurat('');
                setLampiranList([]);
                setFileError('');
              }}
              className={`flex-1 py-1.5 rounded-md font-semibold text-xs flex items-center justify-center gap-2 transition-all ${
                jenis === 'keluar' ? 'bg-white text-brand shadow-xs' : 'text-slate-600'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              Surat Keluar (Non-TTE / Manual)
            </button>
          </div>
          )}

          {/* Row 1: Nomor Agenda & Nomor Surat */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Nomor Urut Agenda (Otomatis)
              </label>
              <input
                type="text"
                value={nomorAgenda}
                onChange={(e) => setNomorAgenda(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:ring-2 focus:ring-blue-500 focus:bg-white text-slate-900"
                placeholder="Cth: AGD-M-2026-087"
                required
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Mencegah nomor urut loncat atau terduplikasi
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Nomor Surat Resmi <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={nomorSurat}
                onChange={(e) => setNomorSurat(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono focus:ring-2 focus:ring-blue-500 text-slate-900"
                placeholder="Cth: 005/7412/ESDM/IX/2026"
                required
              />
            </div>
          </div>

          {/* Khusus Surat Keluar: Tanda Tangan Basah vs TTE */}
          {jenis === 'keluar' && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2.5">
              <div className="flex items-center gap-2 text-amber-900 font-semibold">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Pengaturan Format Tanda Tangan & Penomoran Keluar</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-amber-900 mb-1">
                    Jenis Tanda Tangan
                  </label>
                  <select
                    value={tipeTandaTangan}
                    onChange={(e) => setTipeTandaTangan(e.target.value as TipeTandaTangan)}
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-slate-800 focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="Manual / Basah">Manual / Basah (Tanda Tangan Fisik)</option>
                    <option value="TTE (Elektronik)">TTE (Tanda Tangan Elektronik SRIKANDI)</option>
                  </select>
                  <span className="text-[10px] text-amber-700 mt-0.5 block">
                    {tipeTandaTangan === 'Manual / Basah'
                      ? '✓ Wajib simpan foto/scan berkas fisik karena tidak ada di SRIKANDI.'
                      : 'Tercatat juga di sistem SRIKANDI.'}
                  </span>
                </div>

                <div>
                  <label className="block font-medium text-amber-900 mb-1">
                    Penandatangan Surat
                  </label>
                  <input
                    type="text"
                    value={penandatangan}
                    onChange={(e) => setPenandatangan(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-slate-800"
                    placeholder="Bpk. Rudito (Kepala Kantor)"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Row 2: Tanggal Surat & Tanggal Catat/Kirim */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Tanggal yang Tertera pada Surat
              </label>
              <input
                type="date"
                value={tanggalSurat}
                onChange={(e) => setTanggalSurat(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {jenis === 'masuk' ? 'Tanggal Diterima Kantor' : 'Tanggal Surat Dikirim'}
              </label>
              <input
                type="date"
                value={tanggalCatat}
                onChange={(e) => setTanggalCatat(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
          </div>

          {/* Row 3: Pengirim & Tujuan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {jenis === 'masuk' ? 'Asal Instansi Pengirim' : 'Bagian / Seksi Pengirim'}
              </label>
              <input
                type="text"
                value={asalPengirim}
                onChange={(e) => setAsalPengirim(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-blue-500"
                placeholder={jenis === 'masuk' ? 'Cth: Dinas ESDM / Yayasan Bhakti' : 'Cth: Seksi Pelayanan Pajak'}
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {jenis === 'masuk' ? 'Tujuan / Disposisi Ke' : 'Pihak / Instansi Tujuan'}
              </label>
              <input
                type="text"
                value={tujuanSurat}
                onChange={(e) => setTujuanSurat(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-blue-500"
                placeholder={jenis === 'masuk' ? 'Opsional — Cth: Bpk. Rudito / Seksi Terkait' : 'Cth: Camat Ungaran Barat / UDINUS'}
                required={jenis === 'keluar'}
              />
            </div>
          </div>

          {/* Perihal Surat */}
          <div>
            <label className="block font-semibold text-slate-800 mb-1">
              Perihal Surat <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={perihal}
              onChange={(e) => setPerihal(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:ring-2 focus:ring-blue-500"
              placeholder="Cth: Koordinasi Pendataan Pajak Air Permukaan Wilayah I"
              required
            />
          </div>

          {/* Ringkasan & Kategori */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-800 mb-1">
                Ringkasan Isi / Catatan Singkat
              </label>
              <textarea
                rows={2}
                value={ringkasanIsi}
                onChange={(e) => setRingkasanIsi(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-blue-500"
                placeholder="Rangkuman hal pokok agar staf cepat memahami tanpa membuka lembar fisik..."
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Kategori Surat
              </label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value as KategoriSurat)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-blue-500"
              >
                <option value="Undangan">Undangan</option>
                <option value="Permohonan">Permohonan</option>
                <option value="Pemberitahuan">Pemberitahuan</option>
                <option value="Laporan">Laporan</option>
                <option value="Keputusan">Keputusan</option>
                <option value="Surat Tugas">Surat Tugas</option>
                <option value="Lainnya">Lainnya</option>
              </select>

              <label className="block font-semibold text-slate-800 mt-2 mb-1">
                Lokasi Ordner / Buku Fisik
              </label>
              <input
                type="text"
                value={lokasiFisikBuku}
                onChange={(e) => setLokasiFisikBuku(e.target.value)}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded text-slate-700 text-xs"
                placeholder="Ordner SM-09"
              />

              {jenis === 'masuk' && (
                <>
                  <label className="block font-semibold text-slate-800 mt-2 mb-1">
                    Sifat Surat <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={sifatSurat}
                    onChange={(e) => setSifatSurat(e.target.value as 'Biasa' | 'Penting' | 'Segera')}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Biasa">Biasa</option>
                    <option value="Penting">Penting</option>
                    <option value="Segera">Segera</option>
                  </select>
                </>
              )}
            </div>
          </div>

          {/* Disposisi Awal (Jika Surat Masuk) — disembunyikan saat mode
              Ubah: disposisi tidak disimpan lewat PUT /surat-masuk */}
          {!isEditMode && jenis === 'masuk' && (
            <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl space-y-1.5">
              <label className="block font-semibold text-blue-900">
                Catatan Disposisi Awal (Opsional)
              </label>
              <input
                type="text"
                value={instruksiDisposisi}
                onChange={(e) => setInstruksiDisposisi(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-blue-200 rounded-lg text-slate-800 placeholder:text-slate-400"
                placeholder="Cth: Tindak lanjuti bersama tim teknis dan siapkan rekap..."
              />
              <span className="text-[10px] text-blue-700 block">
                Catatan disposisi ini langsung dapat dilihat oleh staf lain tanpa harus menunggu pimpinan login ke akun pribadi.
              </span>
            </div>
          )}

          {/* Upload Scan / Foto Berkas Section (gaya kotak dropzone visual) */}
          {!isEditMode && (
          <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                <span className="font-semibold text-slate-800">
                  Lampiran Berkas ({lampiranList.length} file)
                </span>
                <label
                  htmlFor="file-upload-input"
                  className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-slate-300 hover:border-blue-400 rounded-lg text-[11px] font-semibold transition-colors"
                >
                  <Upload className="w-3 h-3" />
                  + Tambah File
                </label>
              </div>
              <span className="text-[11px] text-slate-400">
                Maks. 5 MB per file • PDF, JPG/JPEG, PNG
              </span>
            </div>

            {lampiranList.length >= 2 && onSwitchToBatch && (
              <div className="px-3 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <Sparkles className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <span>
                      {mergeAsSingleLetter ? (
                        <>Mode gabung aktif: semua <strong>{lampiranList.length} file</strong> akan disimpan sebagai lampiran dalam <strong>1 surat</strong>.</>
                      ) : (
                        <>Mode pisah aktif (default): <strong>{lampiranList.length} file</strong> akan otomatis dipecah jadi <strong>{lampiranList.length} surat terpisah</strong> saat disimpan.</>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const files = lampiranList
                        .map((l) => l.file)
                        .filter((f): f is File => f instanceof File);
                      handleClose();
                      onSwitchToBatch(files, jenis);
                    }}
                    className="px-3 py-1.5 rounded-md text-white font-semibold shrink-0 transition-opacity hover:opacity-90"
                    style={{ backgroundColor: 'var(--brand)' }}
                  >
                    Buka Antrean ({lampiranList.length})
                  </button>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer text-[11px] font-medium text-amber-950">
                  <input
                    type="checkbox"
                    checked={mergeAsSingleLetter}
                    onChange={(e) => setMergeAsSingleLetter(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  <span>Gabung semua {lampiranList.length} file ke 1 surat ini saja</span>
                </label>
              </div>
            )}

            {fileError && (
              <div className="flex items-start gap-2 px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <span>{fileError}</span>
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleZoneDrop}
              className={`min-h-[132px] border-2 border-dashed rounded-xl p-3 transition-all flex flex-col justify-center ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/80 scale-[1.01]'
                  : 'border-slate-300 bg-white hover:border-blue-400'
              }`}
            >
              <input
                type="file"
                id="file-upload-input"
                multiple
                onChange={handleFileDrop}
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              />

              {lampiranList.length === 0 ? (
                <label
                  htmlFor="file-upload-input"
                  className="cursor-pointer flex flex-col items-center justify-center py-4 text-center gap-1.5 text-slate-500"
                >
                  <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-700">
                    Seret &amp; lepas file PDF atau foto ke kotak ini
                  </span>
                  <span className="text-[11px] text-slate-400">
                    atau klik untuk memilih beberapa file sekaligus
                  </span>
                </label>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {lampiranList.map((att, idx) => (
                    <div
                      key={att.id}
                      className="relative group bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex flex-col items-center text-center gap-1.5 hover:border-blue-300 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setLampiranList(lampiranList.filter((_, i) => i !== idx))}
                        className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-300 flex items-center justify-center shadow-2xs"
                        title="Hapus file"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                        {att.tipe === 'pdf' ? (
                          <FileText className="w-6 h-6 text-rose-500" />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-blue-500" />
                        )}
                      </div>
                      <span
                        className="text-[11px] font-semibold text-slate-800 truncate w-full px-1"
                        title={att.namaFile}
                      >
                        {att.namaFile}
                      </span>
                      <span className="text-[10px] text-slate-400">{att.ukuran}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          )}

          {/* Action Buttons */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            {saveError && (
              <div className="flex items-start gap-2 px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                <span>{saveError}</span>
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                disabled={isSaving}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-60"
              >
                Batal
              </button>
              {!isEditMode && (
                <button
                  type="submit"
                  disabled={isSaving}
                  onClick={() => {
                    keepOpenRef.current = true;
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors disabled:opacity-60"
                >
                  Simpan &amp; Tambah Lagi
                </button>
              )}
              <button
                type="submit"
                disabled={isSaving}
                onClick={() => {
                  keepOpenRef.current = false;
                }}
                className={`px-5 py-2 text-xs font-semibold text-white rounded-lg transition-all shadow-xs flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed ${
                  jenis === 'masuk' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                {isSaving
                  ? 'Menyimpan...'
                  : isEditMode
                    ? 'Simpan Perubahan'
                    : 'Simpan ke Arsip'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};