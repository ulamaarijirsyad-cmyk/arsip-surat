import React, { useEffect, useState } from 'react';
import {
  X,
  Upload,
  FileText,
  Image as ImageIcon,
  Inbox,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ListChecks,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { JenisSurat, KategoriSurat, SuratKeluar, SuratMasuk } from '../types';
import { apiFetch, ApiError } from '../lib/api';
import { formatUkuranFile, uploadLampiran, validasiFileLampiran } from '../lib/documents';
import { extractSuratMetadataFromFile } from '../lib/ocrHelper';
import { appendTask, loadTasks, saveTasks, type TaskLogItem } from '../lib/paperless';

type BatchStatus = 'pending' | 'processing' | 'done' | 'error';

interface BatchRow {
  id: string;
  file: File;
  isPdf: boolean;
  sizeLabel: string;
  status: BatchStatus;
  stage?: string;
  nomorSurat?: string;
  perihal?: string;
  kategori?: KategoriSurat;
  asalPengirim?: string;
  createdId?: number;
  error?: string;
}

interface BatchUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultJenis: JenisSurat;
  initialFiles?: File[];
  ownerUsername: string;
  onTasksChange: (tasks: TaskLogItem[]) => void;
  onComplete: (summary: { created: number; failed: number }) => void;
  onOpenTasks: () => void;
  onUnauthorized: () => void;
}

function humanizeFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/^\d+[\s_-]*/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildFallbackNomor(jenis: JenisSurat, index: number): string {
  const prefix = jenis === 'masuk' ? 'AUTO-SM' : 'AUTO-SK';
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const seq = String(index + 1).padStart(3, '0');
  const tail = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}/${ymd}/${seq}-${tail}`;
}

export const BatchUploadModal: React.FC<BatchUploadModalProps> = ({
  isOpen,
  onClose,
  defaultJenis,
  initialFiles,
  ownerUsername,
  onTasksChange,
  onComplete,
  onOpenTasks,
  onUnauthorized,
}) => {
  const [jenis, setJenis] = useState<JenisSurat>(defaultJenis);
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [hasFinished, setHasFinished] = useState(false);
  const [fileError, setFileError] = useState('');
  const [doneCount, setDoneCount] = useState(0);
  const [failCount, setFailCount] = useState(0);

  const buildRowsFromFiles = (files: File[]): { valid: BatchRow[]; errors: string[] } => {
    const valid: BatchRow[] = [];
    const errors: string[] = [];
    files.forEach((file, idx) => {
      const galat = validasiFileLampiran(file);
      if (galat) {
        errors.push(`${file.name}: ${galat}`);
        return;
      }
      const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
      valid.push({
        id: `batch-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        isPdf,
        sizeLabel: formatUkuranFile(file.size),
        status: 'pending',
      });
    });
    return { valid, errors };
  };

  useEffect(() => {
    if (!isOpen) return;
    setJenis(defaultJenis);
    setHasFinished(false);
    setDoneCount(0);
    setFailCount(0);
    setFileError('');
    if (initialFiles && initialFiles.length > 0) {
      const { valid, errors } = buildRowsFromFiles(initialFiles);
      setRows(valid);
      setFileError(errors.length > 0 ? errors.join(' | ') : '');
    } else {
      setRows([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultJenis, initialFiles]);

  if (!isOpen) return null;

  const addFiles = (fileList: FileList | File[]) => {
    const { valid, errors } = buildRowsFromFiles(Array.from(fileList));
    setFileError(errors.length > 0 ? errors.join(' | ') : '');
    if (valid.length > 0) {
      setRows((prev) => [...prev, ...valid]);
      setHasFinished(false);
    }
  };

  const removeRow = (id: string) => {
    if (isRunning) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const updateRow = (id: string, patch: Partial<BatchRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const updateTaskById = (taskId: string, patch: Partial<TaskLogItem>) => {
    const current = loadTasks();
    const next = current.map((t) => (t.id === taskId ? { ...t, ...patch } : t));
    saveTasks(next);
    onTasksChange(next);
  };

  const handleStartBatch = async () => {
    const targets = rows.filter((r) => r.status === 'pending' || r.status === 'error');
    if (targets.length === 0 || isRunning) return;

    setIsRunning(true);
    setHasFinished(false);
    const todayStr = new Date().toISOString().slice(0, 10);
    let created = 0;
    let failed = 0;

    for (let i = 0; i < targets.length; i++) {
      const row = targets[i];
      updateRow(row.id, { status: 'processing', stage: 'Memulai OCR...', error: undefined });

      const taskList = appendTask({
        nama: row.file.name,
        tipe: 'OCR & Indeks',
        sumber: 'Unggah Web',
        status: 'in_progress',
        keterangan: `Membaca metadata otomatis (${i + 1}/${targets.length})`,
        ownerUsername,
      });
      onTasksChange(taskList);
      const taskId = taskList[0]?.id;

      try {
        const extracted = await extractSuratMetadataFromFile(row.file, (msg) => {
          updateRow(row.id, { stage: msg });
        });

        const fallbackPerihal = humanizeFileName(row.file.name) || 'Arsip Dokumen';
        const nomorSurat = extracted.nomorSurat?.trim() || buildFallbackNomor(jenis, i);
        const perihal = extracted.perihal?.trim() || fallbackPerihal;
        const tanggalSurat = extracted.tanggalSurat || todayStr;
        const kategori: KategoriSurat = extracted.kategori || 'Lainnya';
        const asalPengirim =
          extracted.asalPengirim?.trim() || (jenis === 'masuk' ? 'Instansi Pengirim' : 'Internal Kantor');
        const keterangan = extracted.ringkasan || perihal;

        updateRow(row.id, {
          stage: 'Menyimpan surat ke database...',
          nomorSurat,
          perihal,
          kategori,
          asalPengirim,
        });

        let createdId: number | null = null;
        if (jenis === 'masuk') {
          const res = await apiFetch<{ data?: SuratMasuk }>('/surat-masuk', {
            method: 'POST',
            body: {
              nomor_surat: nomorSurat,
              tanggal_surat: tanggalSurat,
              tanggal_diterima: todayStr,
              asal_instansi: asalPengirim,
              perihal,
              jenis_surat: kategori,
              sifat_surat: 'Biasa',
              penandatangan: null,
              keterangan,
            },
          });
          const id = Number(res.data?.id);
          createdId = Number.isSafeInteger(id) && id > 0 ? id : null;
        } else {
          const res = await apiFetch<{ data?: SuratKeluar }>('/surat-keluar', {
            method: 'POST',
            body: {
              nomor_surat: nomorSurat,
              tanggal_surat: tanggalSurat,
              tanggal_kirim: todayStr,
              tujuan_instansi: asalPengirim,
              perihal,
              jenis_surat: kategori,
              sifat_surat: 'Biasa',
              penandatangan: null,
              status_tte: 'manual',
              keterangan,
            },
          });
          const id = Number(res.data?.id);
          createdId = Number.isSafeInteger(id) && id > 0 ? id : null;
        }

        if (!createdId) {
          throw new Error('ID surat tidak diterima dari server.');
        }

        updateRow(row.id, { stage: 'Mengunggah file lampiran...' });
        await uploadLampiran(createdId, row.file, jenis);

        created += 1;
        setDoneCount((c) => c + 1);
        updateRow(row.id, {
          status: 'done',
          stage: 'Tersimpan sebagai 1 surat terpisah',
          createdId,
        });

        if (taskId) {
          updateTaskById(taskId, {
            status: 'done',
            keterangan: `Berhasil diarsipkan (${nomorSurat} · ${kategori})`,
          });
        }
      } catch (err) {
        if (err instanceof ApiError && err.kind === 'unauthorized') {
          onUnauthorized();
          const msg = 'Sesi login berakhir saat memproses antrean.';
          updateRow(row.id, { status: 'error', stage: undefined, error: msg });
          if (taskId) {
            updateTaskById(taskId, { status: 'failed', keterangan: msg });
          }
          failed += 1;
          setFailCount((c) => c + 1);
          break;
        }

        const msg = err instanceof Error && err.message ? err.message : 'Gagal memproses file.';
        failed += 1;
        setFailCount((c) => c + 1);
        updateRow(row.id, { status: 'error', stage: undefined, error: msg });
        if (taskId) {
          updateTaskById(taskId, { status: 'failed', keterangan: msg });
        }
      }
    }

    setIsRunning(false);
    setHasFinished(true);
    onComplete({ created, failed });
  };

  const total = rows.length;
  const completedTotal = rows.filter((r) => r.status === 'done' || r.status === 'error').length;
  const progressPct = total > 0 ? Math.round((completedTotal / total) * 100) : 0;
  const pendingCount = rows.filter((r) => r.status === 'pending' || r.status === 'error').length;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6">
      <div
        className="rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border overflow-hidden"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
      >
        {/* Header */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-white"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Unggah Massal Otomatis</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                1 file = 1 surat terpisah • OCR otomatis membaca nomor, perihal, pengirim &amp; kategori
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isRunning) onClose();
            }}
            disabled={isRunning}
            className="p-1.5 rounded-lg hover:bg-black/10 disabled:opacity-40 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          {/* Jenis Surat */}
          <div className="flex rounded-lg p-1 border" style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setJenis('masuk')}
              className={`flex-1 py-2 rounded-md font-semibold flex items-center justify-center gap-2 transition-all ${
                jenis === 'masuk' ? 'text-white shadow-xs' : 'opacity-70 hover:opacity-100'
              }`}
              style={jenis === 'masuk' ? { backgroundColor: 'var(--brand)' } : undefined}
            >
              <Inbox className="w-3.5 h-3.5" />
              Surat Masuk
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setJenis('keluar')}
              className={`flex-1 py-2 rounded-md font-semibold flex items-center justify-center gap-2 transition-all ${
                jenis === 'keluar' ? 'text-white shadow-xs' : 'opacity-70 hover:opacity-100'
              }`}
              style={jenis === 'keluar' ? { backgroundColor: 'var(--brand)' } : undefined}
            >
              <Send className="w-3.5 h-3.5" />
              Surat Keluar
            </button>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isRunning) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (!isRunning && e.dataTransfer.files?.length) {
                addFiles(e.dataTransfer.files);
              }
            }}
            className="border-2 border-dashed rounded-xl p-5 text-center transition-all"
            style={{
              borderColor: isDragging ? 'var(--brand)' : 'var(--border-strong)',
              backgroundColor: isDragging ? 'var(--brand-soft)' : 'var(--surface-2)',
            }}
          >
            <input
              type="file"
              id="batch-upload-input"
              multiple
              disabled={isRunning}
              onChange={(e) => {
                if (e.target.files?.length) addFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            />
            <label
              htmlFor="batch-upload-input"
              className={`flex flex-col items-center gap-2 ${isRunning ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
            >
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }}
              >
                <Upload className="w-5 h-5" />
              </div>
              <span className="text-sm font-semibold">
                Seret &amp; lepas banyak PDF atau foto surat ke sini
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Setiap file otomatis dibuatkan 1 arsip surat terpisah • Maks. 5 MB per file (PDF, JPG, PNG)
              </span>
            </label>
          </div>

          {fileError && (
            <div className="flex items-start gap-2 px-3 py-2 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-600">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{fileError}</span>
            </div>
          )}

          {/* Progress Bar */}
          {total > 0 && (isRunning || hasFinished || completedTotal > 0) && (
            <div
              className="p-3 rounded-xl border space-y-2"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                <span>
                  Progres: {completedTotal} / {total} file ({progressPct}%)
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-emerald-600">Berhasil: {rows.filter((r) => r.status === 'done').length}</span>
                  <span className="text-rose-600">Gagal: {rows.filter((r) => r.status === 'error').length}</span>
                </span>
              </div>
              <div className="w-full h-2 rounded-full overflow-hidden bg-slate-200/80">
                <div
                  className="h-full transition-all duration-300"
                  style={{ width: `${progressPct}%`, backgroundColor: 'var(--brand)' }}
                />
              </div>
            </div>
          )}

          {/* Queue List */}
          {rows.length > 0 && (
            <div className="border rounded-xl overflow-hidden" style={{ borderColor: 'var(--border)' }}>
              <div
                className="px-3.5 py-2 border-b flex items-center justify-between font-semibold text-[11px]"
                style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <span>Antrean File ({rows.length})</span>
                {!isRunning && (
                  <button
                    type="button"
                    onClick={() => setRows([])}
                    className="text-rose-600 hover:underline font-medium"
                  >
                    Kosongkan
                  </button>
                )}
              </div>
              <div className="max-h-[260px] overflow-y-auto divide-y" style={{ borderColor: 'var(--border)' }}>
                {rows.map((row) => (
                  <div
                    key={row.id}
                    className="px-3.5 py-2.5 flex items-center gap-3"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                      style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                    >
                      {row.isPdf ? (
                        <FileText className="w-4 h-4 text-rose-500" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-blue-500" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold truncate">{row.file.name}</span>
                        <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {row.sizeLabel}
                        </span>
                      </div>

                      {row.status === 'processing' && (
                        <div className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--brand)' }}>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>{row.stage || 'Memproses...'}</span>
                        </div>
                      )}

                      {row.status === 'done' && (
                        <div className="text-[11px] text-emerald-600 truncate">
                          {row.nomorSurat} · {row.kategori} · {row.perihal}
                        </div>
                      )}

                      {row.status === 'error' && (
                        <div className="text-[11px] text-rose-600 truncate">
                          {row.error || 'Gagal diunggah'}
                        </div>
                      )}

                      {row.status === 'pending' && (
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Menunggu diproses sebagai 1 surat {jenis}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {row.status === 'done' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      )}
                      {row.status === 'error' && (
                        <AlertCircle className="w-4 h-4 text-rose-500" />
                      )}
                      {row.status === 'processing' && (
                        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--brand)' }} />
                      )}
                      {!isRunning && row.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() => removeRow(row.id)}
                          className="p-1 rounded hover:bg-rose-500/10 text-slate-400 hover:text-rose-500"
                          title="Hapus dari antrean"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-6 py-3.5 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={onOpenTasks}
            disabled={isRunning}
            className="px-3 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-black/5 disabled:opacity-50"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)' }}
          >
            <ListChecks className="w-4 h-4" />
            <span>Buka Tasks</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isRunning}
              className="px-4 py-2 rounded-lg border text-xs font-semibold hover:bg-black/5 disabled:opacity-50"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)' }}
            >
              {hasFinished ? 'Selesai & Muat Ulang' : 'Tutup'}
            </button>
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={handleStartBatch}
                disabled={isRunning}
                className="px-4 py-2 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Mulai Unggah ({pendingCount} Surat)</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
