import {
  DEFAULT_CHANNEL_LIBRARY_FILTER_SETTINGS,
  type ChannelLibraryFilterSettings,
  type ChannelLinkedFilter,
  type ChannelOnAirFilter,
  type ChannelTripOpenFilter,
} from '~/utils/channel-library-filters';

export interface ChannelLibraryToolbarFilters {
  search: string;
  librarySettings: ChannelLibraryFilterSettings;
  linkedFilter: ChannelLinkedFilter;
  withinRange: boolean;
  fitsThisRadio: boolean;
  fitCheckRadioSelected: boolean;
  tripOpenFilter: ChannelTripOpenFilter;
  mapRangeActive: boolean;
}

export function hasActiveChannelLibraryFilters(state: ChannelLibraryToolbarFilters): boolean {
  if (state.search.trim().length > 0) {
    return true;
  }

  if (state.librarySettings.bands.length > 0) {
    return true;
  }

  if (state.librarySettings.onAir !== DEFAULT_CHANNEL_LIBRARY_FILTER_SETTINGS.onAir) {
    return true;
  }

  if (state.linkedFilter !== 'all') {
    return true;
  }

  if (state.withinRange) {
    return true;
  }

  if (state.mapRangeActive) {
    return true;
  }

  if (state.tripOpenFilter !== 'all') {
    return true;
  }

  if (state.fitCheckRadioSelected && state.fitsThisRadio) {
    return true;
  }

  return false;
}

export function isFilteredEmptyState(
  displayCount: number,
  scopeAfterSearchCount: number,
  filtersActive: boolean,
): boolean {
  return filtersActive && displayCount === 0 && scopeAfterSearchCount > 0;
}

export function isLibraryScopeEmpty(scopeCount: number): boolean {
  return scopeCount === 0;
}