/**
 * Validasi query string API baca log audit (Phase 2H-4).
 *
 * Semua nilai query dari client divalidasi di sini SEBELUM menyentuh SQL,
 * memakai utilitas bersama di validation/common.ts (ParseResult, tanpa throw).
 *
 * Parameter yang didukung (filter inti — disetujui untuk 2H-4):
 *   page, limit  → parsePagination (default 20, clamp maks 100)
 *   action       → teks, maks 50 (varchar(50) kolom action)
 *   outcome      → HARUS salah satu vocabulary CHECK (006); selain itu 400
 *   actor        → teks, maks 50 (varchar(50) kolom actor_username)
 *   dari, sampai → tanggal YYYY-MM-DD (rentang hari untuk created_at)
 *
 * Kebijakan yang dipegang:
 * - outcome divalidasi KETAT terhadap vocabulary (success|failure|denied)
 *   agar filter selalu sejajar dengan CHECK ck_audit_logs_outcome.
 * - action/actor bersifat teks pencocokan persis — nilai yang tidak dikenal
 *   menghasilkan daftar kosong (bukan error), seperti filter teks lain.
 * - Rentang tanggal dibalik (dari > sampai) → 400, konsisten dengan
 *   parseSuratMasukListQuery.
 * - Tidak ada nilai query yang pernah masuk SQL tanpa parameterized query.
 */
import {
  invalid,
  parsePagination,
  readFilterDate,
  readFilterString,
  valid,
  type Pagination,
  type ParseResult,
} from '../validation/common';

const MAX_ACTION_LENGTH = 50; // = varchar(50) kolom action
const MAX_ACTOR_LENGTH = 50; // = varchar(50) kolom actor_username
const MAX_OUTCOME_LENGTH = 20; // = varchar(20) kolom outcome

/** Harus sama dengan vocabulary CHECK ck_audit_logs_outcome (migrasi 006). */
const VALID_OUTCOMES = ['success', 'failure', 'denied'] as const;

export interface AuditLogListQuery extends Pagination {
  action: string | null;
  outcome: string | null;
  actor: string | null;
  dari: string | null;
  sampai: string | null;
}

/**
 * Parse query string GET /api/audit-logs.
 * Mengembalikan 400 (pesan aman) bila ada parameter yang tidak valid.
 */
export function parseAuditLogListQuery(params: URLSearchParams): ParseResult<AuditLogListQuery> {
  const pagination = parsePagination(params);
  if (pagination.ok === false) return pagination;

  const action = readFilterString(params, 'action', MAX_ACTION_LENGTH);
  if (action.ok === false) return action;

  const outcome = readFilterString(params, 'outcome', MAX_OUTCOME_LENGTH);
  if (outcome.ok === false) return outcome;
  if (
    outcome.value !== null &&
    !VALID_OUTCOMES.includes(outcome.value as (typeof VALID_OUTCOMES)[number])
  ) {
    return invalid('Parameter outcome harus salah satu: success, failure, denied.');
  }

  const actor = readFilterString(params, 'actor', MAX_ACTOR_LENGTH);
  if (actor.ok === false) return actor;

  const dari = readFilterDate(params, 'dari');
  if (dari.ok === false) return dari;

  const sampai = readFilterDate(params, 'sampai');
  if (sampai.ok === false) return sampai;

  if (dari.value && sampai.value && dari.value > sampai.value) {
    return invalid('Rentang tanggal tidak valid: dari melebihi sampai.');
  }

  return valid({
    ...pagination.value,
    action: action.value,
    outcome: outcome.value,
    actor: actor.value,
    dari: dari.value,
    sampai: sampai.value,
  });
}
