import { SuratItem } from '../types';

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

  const qrSvg = buildVerificationMatrixSvg(`${item.jenis}-${item.id}-${item.nomorSurat}`);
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
