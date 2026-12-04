import { invalid, optionalString, requireString, valid, type ParseResult } from '../validation/common';

/**
 * Validasi input API Disposisi (Phase 2G-1).
 *
 * Sumber kebutuhan: form UI ModalDetailSurat — field `kepada` (tujuan
 * teks bebas, wajib), `instruksi` (wajib), `catatan` (opsional).
 * Tanpa library tambahan; semua nilai user divalidasi di SERVER,
 * pesan error hanya menyebut nama field/format — tanpa detail database.
 */

/** Batas teks — mengikuti kolom skema (kepada_teks varchar(150), sisanya text). */
export const MAKS_KEPADA = 150;
export const MAKS_INSTRUKSI = 1000;
export const MAKS_CATATAN = 500;

/** Vocabulary status tindak lanjut baris (sama persis dengan constraint DB ck_disposisi_status). */
export const STATUS_DISPONSI = ['menunggu', 'selesai'] as const;
export type StatusDisposisiRow = (typeof STATUS_DISPONSI)[number];

export interface DisposisiInput {
  kepada: string;
  instruksi: string;
  catatan: string | null;
}

/**
 * Validasi body POST /surat-masuk/:id/disposisi.
 * Field tambahan apa pun dari client (from_user_id, status, created_at, ...)
 * TIDAK PERNAH dibaca — from_user_id diambil dari session.
 */
export function validateDisposisiBody(body: unknown): ParseResult<DisposisiInput> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return invalid('Body request harus berupa objek JSON.');
  }
  const b = body as Record<string, unknown>;

  const kepada = requireString(b.kepada, 'kepada', MAKS_KEPADA);
  if (kepada.ok === false) return kepada;

  const instruksi = requireString(b.instruksi, 'instruksi', MAKS_INSTRUKSI);
  if (instruksi.ok === false) return instruksi;

  const catatan = optionalString(b.catatan, 'catatan', MAKS_CATATAN);
  if (catatan.ok === false) return catatan;

  return valid({ kepada: kepada.value, instruksi: instruksi.value, catatan: catatan.value });
}

/** Validasi body PUT /disposisi/:id/status — hanya { status: 'menunggu' | 'selesai' }. */
export function parseStatusBody(body: unknown): ParseResult<{ status: StatusDisposisiRow }> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return invalid('Body request harus berupa objek JSON.');
  }
  const raw = (body as Record<string, unknown>).status;
  if (raw !== 'menunggu' && raw !== 'selesai') {
    return invalid("Field status harus 'menunggu' atau 'selesai'.");
  }
  return valid({ status: raw });
}
