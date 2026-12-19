import React, { useEffect, useState } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Download,
  ExternalLink,
  RefreshCw,
  FileText,
} from 'lucide-react';

interface ImagePreviewModalProps {
  url: string | null;
  title: string;
  onClose: () => void;
}

export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({
  url,
  title,
  onClose,
}) => {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  // Reset transform setiap kali file berubah
  useEffect(() => {
    setZoom(1);
    setRotation(0);
  }, [url]);

  // Tutup dengan tombol Escape
  useEffect(() => {
    if (!url) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [url, onClose]);

  if (!url) return null;

  const isPdf =
    title.toLowerCase().endsWith('.pdf') ||
    url.toLowerCase().includes('.pdf') ||
    url.toLowerCase().includes('application/pdf');

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = title || (isPdf ? 'dokumen.pdf' : 'lampiran.png');
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl h-[88vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Toolbar */}
        <div className="px-4 py-3 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
              <FileText className={`w-4 h-4 ${isPdf ? 'text-rose-400' : 'text-sky-400'}`} />
            </div>
            <h3 className="text-xs sm:text-sm font-semibold text-white truncate max-w-[180px] sm:max-w-md" title={title}>
              {title || 'Pratinjau Lampiran'}
            </h3>
            <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-800 text-slate-300">
              {isPdf ? 'PDF' : 'Gambar'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {!isPdf && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  title="Perkecil"
                  aria-label="Perkecil"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono text-slate-300 min-w-[44px] text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  title="Perbesar"
                  aria-label="Perbesar"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>

                <span className="w-px h-5 bg-slate-700 mx-0.5" />

                <button
                  type="button"
                  onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  title="Putar kiri 90°"
                  aria-label="Putar kiri 90 derajat"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  title="Putar kanan 90°"
                  aria-label="Putar kanan 90 derajat"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                  }}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  title="Reset tampilan"
                  aria-label="Reset tampilan"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <span className="w-px h-5 bg-slate-700 mx-0.5" />
              </>
            )}

            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
              title="Buka di tab baru"
              aria-label="Buka di tab baru"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
              title="Unduh file"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Unduh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white transition-colors ml-1"
              title="Tutup (Esc)"
              aria-label="Tutup pratinjau"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 overflow-auto bg-slate-950/90 flex items-center justify-center p-4">
          {isPdf ? (
            <iframe
              src={url}
              title={title || 'Pratinjau PDF'}
              className="w-full h-full rounded-xl bg-white border border-slate-700"
            />
          ) : (
            <div className="flex items-center justify-center min-w-full min-h-full">
              <img
                src={url}
                alt={title || 'Pratinjau gambar'}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transition: 'transform 0.2s ease',
                }}
                className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-xl select-none"
                draggable={false}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
