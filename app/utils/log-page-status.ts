export const LOG_PAGE_HELP =
  'QSO contacts stored in the app database. Import and export as ADIF.';

export function logPageStatusLine(options: {
  totalCount: number;
  visibleCount: number;
  searchActive: boolean;
  loading?: boolean;
  error?: string;
}): string {
  if (options.loading) {
    return 'Loading…';
  }

  if (options.error && options.totalCount === 0) {
    return 'Could not load';
  }

  if (options.searchActive) {
    return `${options.visibleCount.toLocaleString()} of ${options.totalCount.toLocaleString()} match the search`;
  }

  const total = options.totalCount;

  return total === 1 ? '1 contact' : `${total.toLocaleString()} contacts`;
}
