import { SuratItem } from '../types';
import { generateQrSvg } from './qrSvg';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Buat matriks SVG QR-style deterministik dari kode surat agar lembar
 * disposisi fisik punya penanda verifikasi unik tanpa library eksternal.
 */
function buildVerificationMatrixSvg(seedText: string): string {
  const size = 15;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const cells: string[] = [];
  const isFinder = (r: number, c: number) =>
    (r < 4 && c < 4) || (r < 4 && c >= size - 4) || (r >= size - 4 && c < 4);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let filled = false;
      if (isFinder(r, c)) {
        const lr = r >= size - 4 ? r - (size - 4) : r;
        const lc = c >= size - 4 ? c - (size - 4) : c;
        filled = lr === 0 || lr === 3 || lc === 0 || lc === 3 || (lr >= 1 && lr <= 2 && lc >= 1 && lc <= 2 && (lr === 1 || lc === 1));
      } else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        filled = (hash >>> 3) % 2 === 0;
      }
      if (filled) {
        cells.push(`<rect x="${c * 4}" y="${r * 4}" width="4" height="4" fill="#0f172a" />`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 ${size * 4} ${size * 4}" shape-rendering="crispEdges">${cells.join('')}</svg>`;
}

/**
 * Buka jendela cetak resmi Lembar Disposisi (siap tanda tangan basah di kantor).
 */
export function printLembarDisposisi(item: SuratItem): void {
  const win = window.open('', '_blank', 'width=860,height=920');
  if (!win) {
    alert('Popup diblokir browser. Izinkan popup untuk mencetak Lembar Disposisi.');
    return;
  }

  const directUrl = `${window.location.origin}/?open=${encodeURIComponent(`${item.jenis}-${item.id}`)}`;
  const qrSvg = generateQrSvg(directUrl, 84);
  const disposisiRows = (item.disposisi ?? [])
    .map(
      (d, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${escapeHtml(d.tanggal)}</td>
        <td>${escapeHtml(d.dari)} &rarr; <strong>${escapeHtml(d.kepada)}</strong></td>
        <td>${escapeHtml(d.instruksi)}${d.catatan ? `<br/><small style="color:#475569;">Catatan: ${escapeHtml(d.catatan)}</small>` : ''}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Lembar Disposisi - ${escapeHtml(item.nomorSurat)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
    .kop { border-bottom: 3px double #0f172a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; }
    .kop h1 { font-size: 16px; margin: 0; letter-spacing: 0.4px; }
    .kop p { margin: 2px 0 0; font-size: 11px; color: #475569; }
    .title { text-align: center; font-size: 14px; font-weight: bold; text-decoration: underline; margin: 12px 0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #334155; padding: 7px 9px; vertical-align: top; text-align: left; }
    th { background: #f1f5f9; width: 22%; font-weight: bold; }
    .box-ttd { display: flex; justify-content: space-between; margin-top: 26px; }
    .ttd-col { width: 45%; text-align: center; }
    .ttd-space { height: 64px; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <div class="kop">
    <div>
      <h1>SISTEM INFORMASI ARSIP SURAT OPERASIONAL</h1>
      <p>Lembar Pengendalian &amp; Disposisi Surat Internal Kantor (Mode LAN)</p>
    </div>
    <div style="text-align:center;">
      ${qrSvg}
      <div style="font-size:9px;color:#475569;margin-top:2px;">ID #${escapeHtml(item.id)}</div>
    </div>
  </div>

  <div class="title">LEMBAR DISPOSISI ${item.jenis === 'masuk' ? 'SURAT MASUK' : 'SURAT KELUAR'}</div>

  <table>
    <tr>
      <th>Nomor Surat</th>
      <td><strong>${escapeHtml(item.nomorSurat)}</strong></td>
      <th>Nomor Agenda</th>
      <td>${escapeHtml(item.nomorAgenda || '-')}</td>
    </tr>
    <tr>
      <th>Tanggal Surat</th>
      <td>${escapeHtml(item.tanggalSurat)}</td>
      <th>${item.jenis === 'masuk' ? 'Tanggal Diterima' : 'Tanggal Dikirim'}</th>
      <td>${escapeHtml(item.tanggalDiterimaAtauKirim)}</td>
    </tr>
    <tr>
      <th>${item.jenis === 'masuk' ? 'Asal Pengirim' : 'Bagian Pembuat'}</th>
      <td>${escapeHtml(item.asalPengirim)}</td>
      <th>Kategori / Sifat</th>
      <td>${escapeHtml(item.kategori)}${item.sifatSurat ? ` (${escapeHtml(item.sifatSurat)})` : ''}</td>
    </tr>
    <tr>
      <th>Perihal</th>
      <td colspan="3"><strong>${escapeHtml(item.perihal)}</strong></td>
    </tr>
    <tr>
      <th>Ringkasan / Keterangan</th>
      <td colspan="3">${escapeHtml(item.ringkasanIsi || '-')}</td>
    </tr>
  </table>

  <table>
    <thead>
      <tr>
        <th style="width:6%;text-align:center;">No</th>
        <th style="width:16%;">Tanggal</th>
        <th style="width:28%;">Alur Disposisi</th>
        <th>Instruksi / Catatan Tindak Lanjut</th>
      </tr>
    </thead>
    <tbody>
      ${
        disposisiRows ||
        `<tr><td colspan="4" style="height:85px;color:#64748b;"><em>Ruang catatan disposisi manual pimpinan / kasi:</em></td></tr>`
      }
    </tbody>
  </table>

  <div class="box-ttd">
    <div class="ttd-col">
      <div>Petugas Arsip / Pencatat,</div>
      <div class="ttd-space"></div>
      <div>( ........................................ )</div>
    </div>
    <div class="ttd-col">
      <div>Pimpinan / Pejabat Pemberi Disposisi,</div>
      <div class="ttd-space"></div>
      <div><strong>${escapeHtml(item.penandatangan || '( ........................................ )')}</strong></div>
    </div>
  </div>

  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  win.document.write(html);
  win.document.close();
}

/**
 * Cetak Buku Agenda Resmi berdasarkan daftar surat yang sedang tampil/terfilter.
 */
export function printBukuAgenda(items: SuratItem[], judul = 'Buku Agenda Arsip Surat'): void {
  const win = window.open('', '_blank', 'width=1024,height=760');
  if (!win) {
    alert('Popup diblokir browser. Izinkan popup untuk mencetak Buku Agenda.');
    return;
  }

  const rows = items
    .map(
      (item, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${item.jenis === 'masuk' ? 'Masuk' : 'Keluar'}</td>
        <td>${escapeHtml(item.nomorAgenda || '-')}</td>
        <td><strong>${escapeHtml(item.nomorSurat)}</strong></td>
        <td>${escapeHtml(item.tanggalSurat)}</td>
        <td>${escapeHtml(item.jenis === 'masuk' ? item.asalPengirim : item.tujuanSurat || item.asalPengirim)}</td>
        <td>${escapeHtml(item.perihal)}</td>
        <td>${escapeHtml(item.jenis === 'masuk' ? item.statusDisposisi || 'Belum Didisposisi' : item.tipeTandaTangan || '-')}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(judul)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 20px; font-size: 11px; }
    h1 { font-size: 15px; margin: 0 0 4px; }
    p { margin: 0 0 14px; color: #475569; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #334155; padding: 6px 7px; text-align: left; vertical-align: top; }
    th { background: #e2e8f0; font-weight: bold; }
    @media print { @page { size: landscape; margin: 10mm; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(judul.toUpperCase())}</h1>
  <p>Dicetak pada ${new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })} — Total ${items.length} dokumen</p>
  <table>
    <thead>
      <tr>
        <th style="width:4%;text-align:center;">No</th>
        <th style="width:7%;">Jenis</th>
        <th style="width:11%;">No. Agenda</th>
        <th style="width:16%;">Nomor Surat</th>
        <th style="width:10%;">Tgl Surat</th>
        <th style="width:18%;">Asal / Tujuan</th>
        <th>Perihal</th>
        <th style="width:14%;">Status / TTE</th>
      </tr>
    </thead>
    <tbody>
      ${rows || '<tr><td colspan="8" style="text-align:center;">Tidak ada data surat untuk dicetak.</td></tr>'}
    </tbody>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  win.document.write(html);
  win.document.close();
}


/**
 * Buka jendela cetak Label Ordner / Map Fisik lengkap dengan matriks QR unik
 * agar staf dapat menempel label di ordner rak arsip fisik.
 */
export function printLabelOrdner(items: SuratItem[], title = 'Label Ordner Arsip SI-ARSIP'): void {
  const win = window.open('', '_blank', 'width=900,height=920');
  if (!win) {
    alert('Popup diblokir browser. Izinkan popup untuk mencetak Label Ordner.');
    return;
  }

  const cards = items
    .map((item) => {
      const directUrl = `${window.location.origin}/?open=${encodeURIComponent(`${item.jenis}-${item.id}`)}`;
      const qrSvg = generateQrSvg(directUrl, 96);
      const badgeBg = item.jenis === 'masuk' ? '#dbeafe' : '#e0e7ff';
      const badgeText = item.jenis === 'masuk' ? '#1d4ed8' : '#4338ca';
      const pihakLabel = item.jenis === 'masuk' ? 'Dari' : 'Kepada';
      const pihak = item.jenis === 'masuk' ? item.asalPengirim : item.tujuanSurat;
      return `
        <div class="label-card">
          <div class="label-qr">${qrSvg}<div class="scan-hint">Scan Arsip</div></div>
          <div class="label-body">
            <div class="label-top">
              <span class="badge" style="background:${badgeBg};color:${badgeText};">
                ${item.jenis === 'masuk' ? 'SURAT MASUK' : 'SURAT KELUAR'}
              </span>
              <span class="agenda">${escapeHtml(item.nomorAgenda || `ID-${item.id}`)}</span>
            </div>
            <div class="nomor">${escapeHtml(item.nomorSurat || 'Tanpa Nomor')}</div>
            <div class="perihal">${escapeHtml(item.perihal || '-')}</div>
            <div class="meta">
              <span><strong>${pihakLabel}:</strong> ${escapeHtml(pihak || '-')}</span>
              <span><strong>Tgl:</strong> ${escapeHtml(item.tanggalSurat || '-')}</span>
            </div>
            ${
              item.lokasiFisikBuku
                ? `<div class="lokasi">Rak / Ordner: ${escapeHtml(item.lokasiFisikBuku)}</div>`
                : `<div class="lokasi muted">Rak / Ordner: (belum diisi)</div>`
            }
          </div>
        </div>
      `;
    })
    .join('');

  win.document.write(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 20px; background: #fff; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0; }
    .toolbar h1 { font-size: 16px; margin: 0; }
    .toolbar p { font-size: 11px; color: #64748b; margin: 2px 0 0; }
    .btn-print { padding: 8px 14px; background: #0f172a; color: #fff; border: none; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .label-card { border: 1.5px dashed #94a3b8; border-radius: 10px; padding: 10px; display: flex; gap: 10px; align-items: center; page-break-inside: avoid; }
    .label-qr { flex-shrink: 0; padding: 4px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; text-align: center; }
    .scan-hint { font-size: 8px; font-weight: 700; color: #475569; margin-top: 2px; letter-spacing: 0.2px; }
    .label-body { flex: 1; min-width: 0; }
    .label-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 4px; }
    .badge { font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 4px; letter-spacing: 0.4px; }
    .agenda { font-family: monospace; font-size: 10px; font-weight: 700; color: #334155; }
    .nomor { font-size: 11px; font-weight: 700; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .perihal { font-size: 10px; color: #334155; margin: 2px 0 4px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .meta { display: flex; flex-direction: column; gap: 1px; font-size: 9.5px; color: #475569; }
    .lokasi { margin-top: 5px; font-size: 9.5px; font-weight: 700; color: #0f766e; background: #f0fdfa; border: 1px solid #99f6e4; padding: 2px 6px; border-radius: 4px; display: inline-block; }
    .lokasi.muted { color: #64748b; background: #f8fafc; border-color: #cbd5e1; font-weight: 500; }
    @media print {
      body { margin: 8mm; }
      .toolbar { display: none; }
      .grid { gap: 8px; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <h1>${escapeHtml(title)}</h1>
      <p>${items.length} label dengan QR Code asli — scan pakai kamera HP untuk langsung membuka arsip &amp; lampiran</p>
    </div>
    <button class="btn-print" onclick="window.print()">Cetak Label</button>
  </div>
  <div class="grid">${cards || '<p>Tidak ada surat untuk dicetak.</p>'}</div>
</body>
</html>`);
  win.document.close();
}
