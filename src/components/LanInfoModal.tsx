import React, { useEffect, useState } from 'react';
import { X, Wifi, Server, Copy, Check, ShieldCheck, Terminal } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface LanInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NetworkInfoResponse {
  port: number;
  lanUrls: string[];
  mode: string;
}

export const LanInfoModal: React.FC<LanInfoModalProps> = ({ isOpen, onClose }) => {
  const [info, setInfo] = useState<NetworkInfoResponse | null>(null);
  const [copiedUrl, setCopiedUrl] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    apiFetch<NetworkInfoResponse>('/network-info')
      .then(setInfo)
      .catch(() => setInfo(null));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(''), 2000);
    } catch {
      // Abaikan bila clipboard diblokir browser
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Wifi className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Mode Akses WiFi Kantor (LAN / Rp 0)
              </h3>
              <p className="text-[11px] text-slate-500">
                Hanya dapat diakses oleh perangkat di jaringan WiFi kantor
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-700">
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
            <div className="font-bold text-emerald-900 flex items-center gap-1.5">
              <Server className="w-4 h-4 text-emerald-700" />
              <span>Alamat Server Aktif di WiFi Kantor:</span>
            </div>
            {info && info.lanUrls.length > 0 ? (
              <div className="space-y-1.5">
                {info.lanUrls.map((url) => (
                  <div
                    key={url}
                    className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-emerald-200 font-mono text-slate-800"
                  >
                    <span>{url}</span>
                    <button
                      onClick={() => handleCopy(url)}
                      className="inline-flex items-center gap-1 text-[11px] font-sans font-semibold text-emerald-700 hover:text-emerald-900"
                    >
                      {copiedUrl === url ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Salin
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-emerald-800">
                Saat dijalankan di PC server kantor dengan <code>npm run server</code>, daftar IP
                WiFi lokal akan otomatis muncul di sini dan di terminal server.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-blue-600" />
              <span>Cara Menjalankan Khusus WiFi Samsat (Tanpa Biaya Cloud):</span>
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-slate-600 leading-relaxed">
              <li>
                Hubungkan 1 PC/laptop kantor ke WiFi Samsat, lalu jalankan{' '}
                <code className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-800">
                  npm run build && npm run server
                </code>
                .
              </li>
              <li>
                Pastikan firewall Windows/Linux mengizinkan port{' '}
                <code className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-800">
                  {info?.port ?? 3001}
                </code>{' '}
                di jaringan Private/Office.
              </li>
              <li>
                Staf ruangan lain cukup membuka alamat IP di atas dari browser HP/PC selama
                terhubung ke WiFi yang sama.
              </li>
            </ol>
          </div>

          <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              Karena berjalan di jaringan lokal kantor, arsip surat dan lampiran fisik aman di
              harddisk kantor dan tidak terbuka ke internet publik.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
