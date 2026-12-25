// ============================================
// JPID PUBLIC SCHOOL — Supabase Range Pagination Helper
// ============================================
// Prevents silent PostgREST `db-max-rows` (default 1,000-row) truncation
// when querying tables expected to grow past 1,000 rows (300 -> 5,000+ students).
// ============================================

export interface PagedResult<T> {
  rows: T[];
  truncated: boolean;
}

/**
 * Fetches all rows from a Supabase query builder using `.range(from, to)` pages.
 * Pass a factory returning a fresh query builder with deterministic `.order(...)`.
 */
export async function fetchAllPaged<T>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  options: { pageSize?: number; maxRows?: number } = {}
): Promise<PagedResult<T>> {
  const pageSize = Math.min(Math.max(options.pageSize ?? 1000, 100), 1000);
  const maxRows = options.maxRows ?? 50_000;
  const rows: T[] = [];
  let offset = 0;

  while (offset < maxRows) {
    const to = Math.min(offset + pageSize - 1, maxRows - 1);
    const { data, error } = await buildQuery(offset, to);
    if (error) {
      throw new Error(error.message || 'Paged database query failed.');
    }
    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);
    if (batch.length < pageSize) {
      return { rows, truncated: false };
    }
    offset += pageSize;
  }

  return { rows, truncated: true };
}
