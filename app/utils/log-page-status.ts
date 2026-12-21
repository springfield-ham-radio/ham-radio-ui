export const LOG_PAGE_HELP =
  'QSO contacts stored in the app database. Import and export as ADIF. Shortcuts: / search, N log contact, M map, Esc clear selection.';

export function logPageStatusLine(options: {
  totalCount: number;
  visibleCount: number;
  searchActive: boolean;
  filtersActive?: boolean;
  loading?: boolean;
  error?: string;
}): string {
  if (options.loading) {
    return 'Loading…';
  }

  if (options.error && options.totalCount === 0) {
    return 'Could not load';
  }

  if (options.filtersActive || options.searchActive) {
    return `${options.visibleCount.toLocaleString()} of ${options.totalCount.toLocaleString()} match filters`;
  }

  const total = options.totalCount;

  return total === 1 ? '1 contact' : `${total.toLocaleString()} contacts`;
}
