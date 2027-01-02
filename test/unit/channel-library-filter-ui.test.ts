import { describe, expect, it } from 'vitest';
import {
  hasActiveChannelLibraryFilters,
  isFilteredEmptyState,
  isLibraryScopeEmpty,
} from '../../app/utils/channel-library-filter-ui.ts';
import { DEFAULT_CHANNEL_LIBRARY_FILTER_SETTINGS } from '../../app/utils/channel-library-filters.ts';

const idle = {
  search: '',
  librarySettings: { ...DEFAULT_CHANNEL_LIBRARY_FILTER_SETTINGS },
  linkedFilter: 'all' as const,
  withinRange: false,
  fitsThisRadio: false,
  fitCheckRadioSelected: false,
  tripOpenFilter: 'all' as const,
  mapRangeActive: false,
};

describe('channel-library-filter-ui', () => {
  it('detects active filters', () => {
    expect(hasActiveChannelLibraryFilters(idle)).toBe(false);
    expect(hasActiveChannelLibraryFilters({ ...idle, search: ' buck ' })).toBe(true);
    expect(hasActiveChannelLibraryFilters({ ...idle, withinRange: true })).toBe(true);
  });

  it('distinguishes filtered empty from library empty', () => {
    expect(isFilteredEmptyState(0, 5, true)).toBe(true);
    expect(isFilteredEmptyState(0, 0, true)).toBe(false);
    expect(isLibraryScopeEmpty(0)).toBe(true);
  });
});