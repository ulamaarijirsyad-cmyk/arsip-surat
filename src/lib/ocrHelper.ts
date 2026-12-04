export interface ExtractedSuratMetadata {
  nomorSurat?: string;
  tanggalSurat?: string; // YYYY-MM-DD
  perihal?: string;
  asalPengirim?: string;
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

/**
 * Ekstrak teks mentah yang tertanam di dalam file PDF (text-layer)
 * tanpa bergantung pada layanan cloud atau internet.
 */
function extractTextFromPdfBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const raw = new TextDecoder('latin1').decode(bytes);
  const chunks: string[] = [];

  // Tangkap string PDF di dalam tanda kurung (...) pada stream teks
  const parenRegex = /\(([^()\\]{2,200})\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(raw)) !== null) {
    const cleaned = match[1]
      .replace(/[^\x20-\x7E\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 2 && /[a-zA-Z0-9]/.test(cleaned)) {
      chunks.push(cleaned);
    }
  }

  return chunks.join(' ');
}

function parseIndonesianDate(text: string): string | undefined {
  // Format: 04 Desember 2026 atau 4 November 2026
  const longMatch = text.match(
    /\b(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Nopember|Desember)\s+(20\d{2})\b/i
  );
  if (longMatch) {
    const day = longMatch[1].padStart(2, '0');
    const month = BULAN_MAP[longMatch[2].toLowerCase()];
    const year = longMatch[3];
    if (month) return `${year}-${month}-${day}`;
  }

  // Format: YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) return isoMatch[0];

  // Format: DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](20\d{2})\b/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  return undefined;
}

/**
 * Ekstrak metadata surat dinas Indonesia (Nomor, Tanggal, Perihal, Instansi)
 * langsung di browser secara lokal/offline (zero-cost).
 */
export async function extractSuratMetadataFromFile(file: File): Promise<ExtractedSuratMetadata> {
  let rawText = '';

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const buf = await file.arrayBuffer();
    rawText = extractTextFromPdfBuffer(buf);
  } else if (file.type.startsWith('text/')) {
    rawText = await file.text();
  }

  // Gabungkan nama file sebagai petunjuk cadangan (mis. surat_005_bapenda_2026-11-04.jpg)
  const combinedSource = `${rawText}\n${file.name.replace(/[_]+/g, ' ')}`;

  // 1. Cari Nomor Surat
  const nomorMatch =
    rawText.match(/(?:Nomor|No\.?)\s*[:\-]\s*([A-Z0-9./-]{4,60})/i) ||
    combinedSource.match(/\b(\d{2,4}\/[A-Z0-9.-]{2,20}\/[A-Z0-9./-]{2,20})\b/i);

  // 2. Cari Tanggal Surat
  const tanggalSurat = parseIndonesianDate(combinedSource);

  // 3. Cari Perihal / Hal
  const perihalMatch = rawText.match(
    /(?:Perihal|Hal)\s*[:\-]\s*([^\n]{5,140}?)(?=\s+(?:Kepada|Yth|Dengan|Lampiran|Sifat|$))/i
  );

  // 4. Cari Asal Instansi / Kop Surat
  const instansiMatch = rawText.match(
    /((?:PEMERINTAH|DINAS|BADAN|UPPD|SAMSAT|KEMENTERIAN|KECAMATAN|BAPENDA)[A-Z0-9\s.,-]{4,80})/i
  );

  const result: ExtractedSuratMetadata = {
    nomorSurat: nomorMatch?.[1]?.trim(),
    tanggalSurat,
    perihal: perihalMatch?.[1]?.trim(),
    asalPengirim: instansiMatch?.[1]?.trim(),
    fieldsFound: 0,
    note: '',
  };

  if (rawText.trim().length > 20) {
    result.ringkasan = rawText.replace(/\s+/g, ' ').trim().slice(0, 180);
  }

  const count = [
    result.nomorSurat,
    result.tanggalSurat,
    result.perihal,
    result.asalPengirim,
  ].filter(Boolean).length;
  result.fieldsFound = count;

  if (count > 0) {
    result.note = `Berhasil mengekstrak ${count} kolom otomatis dari dokumen secara lokal.`;
  } else if (file.type.startsWith('image/')) {
    result.note =
      'File berupa foto/scan gambar (tanpa lapisan teks). Silakan lengkapi detail secara manual.';
  } else {
    result.note =
      'PDF berupa hasil scan gambar tanpa teks tertanam. Silakan lengkapi detail secara manual.';
  }

  return result;
}
