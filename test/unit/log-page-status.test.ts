import { describe, expect, it } from 'vitest';
import { LOG_PAGE_HELP, logPageStatusLine } from '../../app/utils/log-page-status.ts';

describe('log page status', () => {
  it('should format counts and filter scope', () => {
    expect(logPageStatusLine({ totalCount: 120, visibleCount: 120, searchActive: false })).toBe('120 contacts');
    expect(
      logPageStatusLine({ totalCount: 120, visibleCount: 4, searchActive: true }),
    ).toBe('4 of 120 match filters');
    expect(
      logPageStatusLine({ totalCount: 120, visibleCount: 4, searchActive: false, filtersActive: true }),
    ).toBe('4 of 120 match filters');
  });

  it('should format loading and error states', () => {
    expect(logPageStatusLine({ totalCount: 0, visibleCount: 0, searchActive: false, loading: true })).toBe(
      'Loading…',
    );
    expect(
      logPageStatusLine({ totalCount: 0, visibleCount: 0, searchActive: false, error: 'nope' }),
    ).toBe('Could not load');
  });

  it('should expose stable page help copy', () => {
    expect(LOG_PAGE_HELP).toContain('ADIF');
    expect(LOG_PAGE_HELP).toContain('Esc');
  });
});
