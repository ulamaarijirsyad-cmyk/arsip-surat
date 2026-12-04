/**
 * Validasi khusus API Surat Keluar (Phase 2F-1).
 *
 * Semua nilai body/query dari client divalidasi di sini SEBELUM
 * menyentuh SQL. Kolom & panjang maksimal mengikuti schema:
 *   nomor_surat     varchar(100) NOT NULL   (migration 001)
 *   tanggal_surat   date         NOT NULL   (migration 001)
 *   tanggal_kirim   date         NOT NULL di aplikasi
 *                                (kolom nullable dari migration 004 —
 *                                 baris lama tanpa tanggal_kirim dibaca
 *                                 sebagai tanggal_surat)
 *   tujuan_instansi varchar(200) NOT NULL   (migration 001)
 *   jenis_surat     varchar(50)  NOT NULL   (migration 001)
 *   sifat_surat     varchar(50)  NOT NULL   (migration 001)
 *   penandatangan   varchar(150) NULL       (migration 001)
 *   status_tte      varchar(30)  NOT NULL DEFAULT 'belum'
 *                   (komentar skema: vocabulary final menyusul phase TTE;
 *                    API memakai token 'manual' | 'elektronik' | 'belum')
 *   perihal / keterangan text (batas aplikasi: MAX_TEKS)
 *
 * Field id, created_by, created_at, updated_at, deleted_at TIDAK
 * PERNAH dibaca dari body — created_by diambil dari session, sisanya
 * diatur oleh database.
 */
import {
  invalid,
  optionalString,
  parseDateOnly,
  parsePagination,
  readFilterDate,
  readFilterString,
  requireString,
  valid,
  type Pagination,
  type ParseResult,
} from '../validation/common';

/** Batas panjang mengikuti kolom schema + batas aplikasi untuk teks bebas. */
const MAX_NOMOR_SURAT = 100;
const MAX_TUJUAN_INSTANSI = 200;
const MAX_JENIS_SURAT = 50;
const MAX_SIFAT_SURAT = 50;
const MAX_PENANDATANGAN = 150;
const MAX_STATUS_TTE = 30;
const MAX_TEKS = 5000;

/**
 * Vocabulary token status_tte yang diizinkan API — sama persis dengan
 * pemetaan UI (App.tsx) dan pemakaian filter/list route surat keluar.
 * Tanpa whitelist, kolom varchar(30) akan menerima nilai string sembarang
 * dan merusak filter Non-TTE serta pemetaan label UI.
 */
export const STATUS_TTE_VALUES = ['manual', 'elektronik', 'belum'] as const;
export type StatusTteToken = (typeof STATUS_TTE_VALUES)[number];

export interface SuratKeluarInput {
  nomor_surat: string;
  tanggal_surat: string;
  tanggal_kirim: string;
  tujuan_instansi: string;
  perihal: string;
  jenis_surat: string;
  sifat_surat: string;
  penandatangan: string | null;
  status_tte: string;
  keterangan: string | null;
}

/**
 * Validasi body POST/PUT /api/surat-keluar.
 * PUT memakai validasi yang SAMA KETATNYA (full-replace): field wajib
 * wajib ada; field opsional yang tidak dikirim menjadi null.
 */
export function validateSuratKeluarBody(body: unknown): ParseResult<SuratKeluarInput> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return invalid('Format permintaan tidak valid.');
  }
  const b = body as Record<string, unknown>;

  const nomor = requireString(b.nomor_surat, 'nomor_surat', MAX_NOMOR_SURAT);
  if (nomor.ok === false) return nomor;

  const tanggalSurat = parseDateOnly(b.tanggal_surat, 'tanggal_surat');
  if (tanggalSurat.ok === false) return tanggalSurat;

  const tanggalKirim = parseDateOnly(b.tanggal_kirim, 'tanggal_kirim');
  if (tanggalKirim.ok === false) return tanggalKirim;

  // Bandingan leksikografis YYYY-MM-DD = kronologis (surat terbit dulu,
  // dikirim sesudahnya — aturan sama dengan tanggal_diterima surat masuk).
  if (tanggalKirim.value < tanggalSurat.value) {
    return invalid('tanggal_kirim tidak boleh lebih awal dari tanggal_surat.');
  }

  const tujuan = requireString(b.tujuan_instansi, 'tujuan_instansi', MAX_TUJUAN_INSTANSI);
  if (tujuan.ok === false) return tujuan;

  const perihal = requireString(b.perihal, 'perihal', MAX_TEKS);
  if (perihal.ok === false) return perihal;

  const jenis = requireString(b.jenis_surat, 'jenis_surat', MAX_JENIS_SURAT);
  if (jenis.ok === false) return jenis;

  const sifat = requireString(b.sifat_surat, 'sifat_surat', MAX_SIFAT_SURAT);
  if (sifat.ok === false) return sifat;

  const penandatangan = optionalString(b.penandatangan, 'penandatangan', MAX_PENANDATANGAN);
  if (penandatangan.ok === false) return penandatangan;

  // Kolom NOT NULL DEFAULT 'belum' — tanpa nilai → placeholder 'belum'.
  const statusTte = optionalString(b.status_tte, 'status_tte', MAX_STATUS_TTE);
  if (statusTte.ok === false) return statusTte;

  // Whitelist ketat vocabulary token (pola sama dengan parseStatusBody pada
  // disposisi/validation.ts): nilai di luar 'manual' | 'elektronik' | 'belum'
  // ditolak dengan pesan aman, bukan disimpan apa adanya ke kolom varchar(30).
  if (statusTte.value !== null && !(STATUS_TTE_VALUES as readonly string[]).includes(statusTte.value)) {
    return invalid(`Field status_tte harus salah satu: ${STATUS_TTE_VALUES.join(', ')}.`);
  }

  const keterangan = optionalString(b.keterangan, 'keterangan', MAX_TEKS);
  if (keterangan.ok === false) return keterangan;

  return valid({
    nomor_surat: nomor.value,
    tanggal_surat: tanggalSurat.value,
    tanggal_kirim: tanggalKirim.value,
    tujuan_instansi: tujuan.value,
    perihal: perihal.value,
    jenis_surat: jenis.value,
    sifat_surat: sifat.value,
    penandatangan: penandatangan.value,
    status_tte: statusTte.value ?? 'belum',
    keterangan: keterangan.value,
  });
}

export interface SuratKeluarListQuery extends Pagination {
  q: string | null;
  jenis_surat: string | null;
  sifat_surat: string | null;
  status_tte: string | null;
  tanggal_dari: string | null;
  tanggal_sampai: string | null;
}

/**
 * Validasi query string GET /api/surat-keluar:
 *   page, limit, q, jenis_surat, sifat_surat, status_tte,
 *   tanggal_dari, tanggal_sampai
 */
export function parseSuratKeluarListQuery(params: URLSearchParams): ParseResult<SuratKeluarListQuery> {
  const pagination = parsePagination(params);
  if (pagination.ok === false) return pagination;

  const q = readFilterString(params, 'q', 200);
  if (q.ok === false) return q;

  const jenis = readFilterString(params, 'jenis_surat', MAX_JENIS_SURAT);
  if (jenis.ok === false) return jenis;

  const sifat = readFilterString(params, 'sifat_surat', MAX_SIFAT_SURAT);
  if (sifat.ok === false) return sifat;

  const statusTte = readFilterString(params, 'status_tte', MAX_STATUS_TTE);
  if (statusTte.ok === false) return statusTte;

  const dari = readFilterDate(params, 'tanggal_dari');
  if (dari.ok === false) return dari;

  const sampai = readFilterDate(params, 'tanggal_sampai');
  if (sampai.ok === false) return sampai;

  if (dari.value && sampai.value && dari.value > sampai.value) {
    return invalid('Rentang tanggal tidak valid: tanggal_dari melebihi tanggal_sampai.');
  }

  return valid({
    ...pagination.value,
    q: q.value,
    jenis_surat: jenis.value,
    sifat_surat: sifat.value,
    status_tte: statusTte.value,
    tanggal_dari: dari.value,
    tanggal_sampai: sampai.value,
  });
}
