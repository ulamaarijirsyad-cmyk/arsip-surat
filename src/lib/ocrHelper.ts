import { KategoriSurat } from '../types';

export interface ExtractedSuratMetadata {
  nomorSurat?: string;
  tanggalSurat?: string; // YYYY-MM-DD
  perihal?: string;
  asalPengirim?: string;
  kategori?: KategoriSurat;
  ringkasan?: string;
  fieldsFound: number;
  note: string;
}

const BULAN_MAP: Record<string, string> = {
  januari: '01',
  februari: '02',
  maret: '03',
  april: '04',
  mei: '05',
  juni: '06',
  juli: '07',
  agustus: '08',
  september: '09',
  oktober: '10',
  november: '11',
  nopember: '11',
  desember: '12',
};

const VALID_KATEGORI: KategoriSurat[] = [
  'Undangan',
  'Permohonan',
  'Pemberitahuan',
  'Laporan',
  'Keputusan',
  'Surat Tugas',
  'Lainnya',
];

interface TesseractGlobal {
  recognize: (
    image: File | Blob | string,
    lang?: string,
    options?: { logger?: (m: { status?: string; progress?: number }) => void }
  ) => Promise<{ data: { text: string } }>;
}

/**
 * Muat Tesseract.js secara dinamis dari CDN hanya ketika pengguna mengunggah
 * foto/gambar (JPG/PNG), sehingga tidak menambah ukuran bundle dan tidak
 * memblokir build jika offline.
 */
function loadTesseractFromCdn(): Promise<TesseractGlobal> {
  const win = window as unknown as { Tesseract?: TesseractGlobal };
  if (win.Tesseract) return Promise.resolve(win.Tesseract);

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-tesseract-cdn="1"]');
    if (existing) {
      existing.addEventListener('load', () => {
        if (win.Tesseract) resolve(win.Tesseract);
        else reject(new Error('Tesseract gagal dimuat.'));
      });
      existing.addEventListener('error', () => reject(new Error('Gagal mengunduh mesin OCR.')));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    script.dataset.tesseractCdn = '1';
    script.onload = () => {
      if (win.Tesseract) resolve(win.Tesseract);
      else reject(new Error('Tesseract tidak tersedia setelah dimuat.'));
    };
    script.onerror = () => reject(new Error('Tidak dapat memuat mesin OCR (offline/diblokir).'));
    document.head.appendChild(script);
  });
}

/**
 * Ekstrak teks mentah yang tertanam di dalam file PDF (text-layer)
 * tanpa bergantung pada layanan cloud atau internet.
 */
function extractTextFromPdfBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const raw = new TextDecoder('latin1').decode(bytes);
  const chunks: string[] = [];

  const parenRegex = /\(([^()\\]{2,200})\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(raw)) !== null) {
    const cleaned = match[1]
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const isMetadataNoise =
      /^(?:Canva|Adobe|Microsoft|Word|Skia|Quartz|PDFium|Creator|Producer|sRGB|IEC61966|D:20\d{6}|[a-z]{2}-[A-Z]{2}\s+Canva)/i.test(cleaned) ||
      /IEC61966|ICC_Profile|xmp:|xmlns/i.test(cleaned);
    if (!isMetadataNoise && cleaned.length >= 3 && /[a-zA-Z]/.test(cleaned)) {
      chunks.push(cleaned);
    }
  }

  return chunks.join(' ');
}

function parseIndonesianDate(text: string): string | undefined {
  const longMatch = text.match(
    /\b(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Nopember|Desember)\s+(20\d{2})\b/i
  );
  if (longMatch) {
    const day = longMatch[1].padStart(2, '0');
    const month = BULAN_MAP[longMatch[2].toLowerCase()];
    const year = longMatch[3];
    if (month) return `${year}-${month}-${day}`;
  }

  const isoMatch = text.match(/\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) return isoMatch[0];

  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](20\d{2})\b/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  return undefined;
}

function detectKategori(rawText: string, fileName: string, perihal?: string): KategoriSurat | undefined {
  const explicitMatch = rawText.match(
    /Kategori\s*[:\-]\s*(Surat\s+Tugas|Undangan|Permohonan|Pemberitahuan|Laporan|Keputusan|Lainnya)/i
  );
  if (explicitMatch) {
    const normalized = explicitMatch[1].replace(/\s+/g, ' ').trim().toLowerCase();
    const found = VALID_KATEGORI.find((k) => k.toLowerCase() === normalized);
    if (found) return found;
  }

  const haystack = `${perihal || ''} ${fileName.replace(/[_-]+/g, ' ')} ${rawText.slice(0, 260)}`.toLowerCase();
  if (/\bsurat\s+tugas\b/.test(haystack)) return 'Surat Tugas';
  if (/\bundangan\b|\brakor\b|\brapat\b|\bupacara\b|\bsosialisasi\b/.test(haystack)) return 'Undangan';
  if (/\bpermohonan\b|\bmohon\b|\bpengajuan\b/.test(haystack)) return 'Permohonan';
  if (/\bpemberitahuan\b|\bedaran\b|\bpengumuman\b|\bcuti\b/.test(haystack)) return 'Pemberitahuan';
  if (/\blaporan\b|\binventaris\b|\brekap\b|\baudit\b|\bkearsipan\b|\bbackup\b/.test(haystack)) return 'Laporan';
  if (/\bkeputusan\b|\bsk\b|\bjadwal\s+piket\b/.test(haystack)) return 'Keputusan';
  return undefined;
}

function parseSuratFields(rawText: string, fileName: string): Omit<ExtractedSuratMetadata, 'fieldsFound' | 'note'> {
  const cleanText = rawText.replace(/\s+/g, ' ').trim();
  const combinedSource = `${cleanText}\n${fileName.replace(/[_]+/g, ' ')}`;

  const nomorMatch =
    cleanText.match(/(?:Nomor|No\.?)\s*[:\-]\s*([A-Z0-9./-]{4,60})/i) ||
    combinedSource.match(/\b(\d{2,4}\/[A-Z0-9.-]{2,20}\/[A-Z0-9./-]{2,20})\b/i);

  const tanggalSurat = parseIndonesianDate(combinedSource);

  const perihalMatch = cleanText.match(
    /(?:Perihal|Hal)\s*[:\-]\s*(.+?)(?=\s+(?:Kepada|Yth|Dengan|Lampiran|Sifat|Demikian|Kategori|Isi|Catatan|$))/i
  );
  const perihalCleaned = perihalMatch?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 140);

  // Prioritaskan baris eksplisit "Pengirim :" atau "Dari :" agar tidak salah
  // menangkap teks kop surat seperti "DINAS UJI COBA - SI-ARSIP Nomor".
  const explicitPengirimMatch = cleanText.match(
    /(?:Pengirim|Dari|Asal(?:\s+Instansi)?)\s*[:\-]\s*(.+?)(?=\s+(?:Tujuan|Kepada|Yth|Kategori|Perihal|Hal|Tanggal|Sifat|Lampiran|Dengan|$))/i
  );

  let asalPengirim = explicitPengirimMatch?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 80);

  if (!asalPengirim) {
    const instansiMatch = cleanText.match(
      /((?:PEMERINTAH|DINAS|BADAN|UPPD|SAMSAT|KEMENTERIAN|KECAMATAN|BAPENDA)[A-Z0-9\s.,-]{4,70})/i
    );
    const candidate = instansiMatch?.[1]
      ?.replace(/\s+(?:Nomor|No\.?|Tanggal|Perihal|Hal)\b.*$/i, '')
      .trim();
    if (candidate && candidate.length >= 4) {
      asalPengirim = candidate;
    }
  }

  const kategori = detectKategori(cleanText, fileName, perihalCleaned);

  const ringkasan = cleanText.length > 20 ? cleanText.slice(0, 180) : undefined;

  return {
    nomorSurat: nomorMatch?.[1]?.trim(),
    tanggalSurat,
    perihal: perihalCleaned,
    asalPengirim,
    kategori,
    ringkasan,
  };
}

/**
 * Ekstrak metadata surat dinas Indonesia (Nomor, Tanggal, Perihal, Instansi, Kategori):
 * - PDF ber-teks: diekstrak instan secara lokal/offline.
 * - Foto/Gambar (JPG/PNG): menggunakan OCR Tesseract.js di browser.
 */
export async function extractSuratMetadataFromFile(
  file: File,
  onProgress?: (status: string) => void
): Promise<ExtractedSuratMetadata> {
  let rawText = '';
  let usedImageOcr = false;

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    onProgress?.('Membaca teks dari file PDF...');
    const buf = await file.arrayBuffer();
    rawText = extractTextFromPdfBuffer(buf);
  } else if (file.type.startsWith('text/')) {
    rawText = await file.text();
  } else if (file.type.startsWith('image/')) {
    try {
      onProgress?.('Memuat mesin OCR untuk membaca foto surat...');
      const tesseract = await loadTesseractFromCdn();
      onProgress?.('Membaca teks dari foto surat (OCR)...');
      const res = await tesseract.recognize(file, 'ind+eng', {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            onProgress?.(`Membaca foto surat (OCR ${Math.round(m.progress * 100)}%)...`);
          }
        },
      });
      rawText = res.data.text || '';
      usedImageOcr = true;
    } catch {
      const fallback = parseSuratFields('', file.name);
      return {
        ...fallback,
        fieldsFound: fallback.kategori ? 1 : 0,
        note: 'Mesin OCR gambar tidak dapat dimuat (mode offline/LAN). Metadata diambil dari nama file.',
      };
    }
  }

  const parsed = parseSuratFields(rawText, file.name);
  const count = [
    parsed.nomorSurat,
    parsed.tanggalSurat,
    parsed.perihal,
    parsed.asalPengirim,
    parsed.kategori,
  ].filter(Boolean).length;

  let note = '';
  if (count > 0) {
    note = usedImageOcr
      ? `OCR foto berhasil mengekstrak ${count} kolom otomatis.`
      : `Berhasil mengekstrak ${count} kolom otomatis dari dokumen PDF.`;
  } else if (usedImageOcr) {
    note = 'Foto telah dipindai OCR, namun pola nomor/perihal tidak terbaca jelas. Silakan lengkapi manual.';
  } else {
    note = 'PDF berupa hasil scan gambar tanpa teks tertanam. Silakan lengkapi detail secara manual.';
  }

  return {
    ...parsed,
    fieldsFound: count,
    note,
  };
}
