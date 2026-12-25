// ============================================
// JPID PUBLIC SCHOOL — Date, Validation & Filter Utilities
// ============================================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's calendar date in Asia/Kolkata (IST) formatted as YYYY-MM-DD.
 * Avoids UTC date drift between 00:00 and 05:30 IST.
 */
export function getIndiaTodayDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Strict UUID v4/standard format validator.
 */
export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Validates YYYY-MM-DD calendar date format and real date validity.
 */
export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE_REGEX.test(value.trim())) return false;
  const [y, m, d] = value.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Sanitizes free-text search strings before use inside PostgREST `.or()` / `.ilike()` filters.
 * Strips PostgREST grammar delimiters (`,`, `(`, `)`, `:`, `"`, `'`) and escapes LIKE wildcards.
 */
export function sanitizePostgrestSearch(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[,():"'\\]/g, ' ')
    .replace(/[%_]/g, '\\$&')
    .replace(/\s+/g, ' ')
    .slice(0, 100);
}

/**
 * Converts rupees to integer paise to prevent IEEE-754 floating-point drift.
 */
export function toPaise(amount: number): number {
  return Math.round(amount * 100);
}
