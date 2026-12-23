import React, { useEffect, useRef, useState } from 'react';
import { FileText, Image as ImageIcon } from 'lucide-react';
import { SuratItem } from '../types';
import { fetchBlobLampiran, fetchDaftarLampiran } from '../lib/documents';

interface CachedPreview {
  kind: 'image' | 'pdf' | 'none';
  url?: string;
  fileName?: string;
}

// Cache per sesi agar tidak memanggil ulang API saat berpindah tab/render ulang
const previewCache = new Map<string, CachedPreview>();
const inflightMap = new Map<string, Promise<CachedPreview>>();

async function resolvePreview(item: SuratItem): Promise<CachedPreview> {
  const key = `${item.jenis}-${item.id}`;
  const cached = previewCache.get(key);
  if (cached) return cached;

  const existing = inflightMap.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<CachedPreview> => {
    try {
      const list = await fetchDaftarLampiran(item.id, item.jenis);
      if (!list || list.length === 0) {
        const res: CachedPreview = { kind: 'none' };
        previewCache.set(key, res);
        return res;
      }
      const first = list[0];
      const isPdf =
        first.mime_type === 'application/pdf' ||
        first.original_filename.toLowerCase().endsWith('.pdf');
      const isImg =
        first.mime_type.startsWith('image/') ||
        /\.(jpg|jpeg|png|webp)$/i.test(first.original_filename);

      if (!isPdf && !isImg) {
        const res: CachedPreview = { kind: 'none', fileName: first.original_filename };
        previewCache.set(key, res);
        return res;
      }

      const blob = await fetchBlobLampiran(first.id, 'content');
      const typedBlob =
        blob.type || (!isPdf ? first.mime_type : 'application/pdf')
          ? new Blob([blob], { type: isPdf ? 'application/pdf' : first.mime_type || blob.type })
          : blob;
      const url = URL.createObjectURL(typedBlob);
      const res: CachedPreview = {
        kind: isPdf ? 'pdf' : 'image',
        url,
        fileName: first.original_filename,
      };
      previewCache.set(key, res);
      return res;
    } catch {
      const res: CachedPreview = { kind: 'none' };
      previewCache.set(key, res);
      return res;
    } finally {
      inflightMap.delete(key);
    }
  })();

  inflightMap.set(key, promise);
  return promise;
}

interface SuratMiniPreviewProps {
  item: SuratItem;
}

export const SuratMiniPreview: React.FC<SuratMiniPreviewProps> = ({ item }) => {
  const key = `${item.jenis}-${item.id}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [preview, setPreview] = useState<CachedPreview | null>(
    () => previewCache.get(key) ?? null
  );

  useEffect(() => {
    const cached = previewCache.get(key);
    if (cached) {
      setPreview(cached);
      return;
    }
    setPreview(null);
  }, [key]);

  useEffect(() => {
    if (!item.apiSource || previewCache.has(key)) {
      setVisible(true);
      return;
    }
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: '160px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [key, item.apiSource]);

  useEffect(() => {
    if (!visible || !item.apiSource || previewCache.has(key)) return;
    let active = true;
    resolvePreview(item).then((res) => {
      if (active) setPreview(res);
    });
    return () => {
      active = false;
    };
  }, [visible, key, item]);

  const sender = (item.jenis === 'masuk' ? item.asalPengirim : item.tujuanSurat) || 'Instansi';
  const snippet = (item.ringkasanIsi || item.perihal || '').trim();

  if (preview?.kind === 'image' && preview.url) {
    return (
      <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-slate-100">
        <img
          src={preview.url}
          alt={preview.fileName || item.perihal}
          className="w-full h-full object-cover object-top"
          loading="lazy"
        />
        {preview.fileName && (
          <div className="absolute bottom-1 left-1 right-14 flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] truncate">
            <ImageIcon className="w-2.5 h-2.5 shrink-0" />
            <span className="truncate">{preview.fileName}</span>
          </div>
        )}
      </div>
    );
  }

  if (preview?.kind === 'pdf' && preview.url) {
    return (
      <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-white">
        <object
          data={`${preview.url}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
          type="application/pdf"
          className="w-full h-full pointer-events-none select-none"
        >
          {/* Fallback rapi bila viewer PDF browser diblokir / mobile */}
          <div className="w-full h-full p-2.5 flex flex-col gap-1 overflow-hidden text-left bg-white">
            <div className="flex items-center gap-1 text-[9px] font-bold text-rose-600">
              <FileText className="w-3 h-3 shrink-0" />
              <span className="truncate">PDF Terlampir</span>
            </div>
            <div className="text-[8.5px] font-mono font-semibold truncate text-sky-700">
              {item.nomorSurat}
            </div>
            <div className="text-[9px] font-semibold truncate text-slate-800">{sender}</div>
            <p className="text-[8px] leading-[1.35] line-clamp-3 text-slate-600">{snippet}</p>
          </div>
        </object>
        {preview.fileName && (
          <div className="absolute bottom-1 left-1 right-14 flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[9px] truncate">
            <FileText className="w-2.5 h-2.5 shrink-0 text-rose-300" />
            <span className="truncate">{preview.fileName}</span>
          </div>
        )}
      </div>
    );
  }

  // Fallback rapi: pratinjau teks asli surat (bukan garis-garis placeholder kosong)
  return (
    <div
      ref={containerRef}
      className="w-full h-full p-2.5 flex flex-col gap-1 overflow-hidden text-left"
    >
      <div
        className="text-[8.5px] font-mono font-semibold truncate pr-14"
        style={{ color: 'var(--brand-text)' }}
      >
        {item.nomorSurat}
      </div>
      <div
        className="text-[9px] font-semibold truncate pr-14"
        style={{ color: 'var(--text)' }}
      >
        {sender}
      </div>
      <p
        className="text-[8.5px] leading-[1.35] line-clamp-3 mt-0.5"
        style={{ color: 'var(--text-muted)' }}
      >
        {snippet || 'Tidak ada ringkasan isi.'}
      </p>
    </div>
  );
};
