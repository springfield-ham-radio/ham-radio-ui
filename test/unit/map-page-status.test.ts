import { describe, expect, it } from 'vitest';
import {
  MAP_PAGE_HELP,
  mapNotPlottedBadge,
  mapNotPlottedItemCount,
  mapPageStatusLine,
  mapPlottedContactCount,
} from '../../app/utils/map-page-status.ts';

describe('map page status', () => {
  it('should sum plotted contacts from feature counts', () => {
    expect(
      mapPlottedContactCount([
        { properties: { count: 3 } },
        { properties: { count: 1 } },
      ]),
    ).toBe(4);
  });

  it('should format plotted layer counts with singular forms', () => {
    expect(mapPageStatusLine(8, 16, 42)).toBe('8 repeaters · 16 channels · 42 contacts plotted');
    expect(mapPageStatusLine(1, 1, 1)).toBe('1 repeater · 1 channel · 1 contact plotted');
  });

  it('should count unplottable items for the header badge', () => {
    expect(
      mapNotPlottedItemCount({
        repeaterUnlocated: 2,
        channelUnlocated: 1,
        contactUnmapped: 0,
        stationHomeUnlocated: true,
        stationOtherUnlocated: 0,
      }),
    ).toBe(4);

    expect(
      mapNotPlottedBadge(
        ['3 repeaters lack coordinates', '2 contacts have no grid'],
        3,
      ),
    ).toEqual({
      label: '3 not plotted',
      color: 'warning',
      icon: 'i-lucide-map-pin-off',
      tooltip: '3 repeaters lack coordinates 2 contacts have no grid',
    });

    expect(mapNotPlottedBadge([], 1)).toEqual({
      label: 'Not plotted',
      color: 'warning',
      icon: 'i-lucide-map-pin-off',
      tooltip: undefined,
    });
  });

  it('should expose stable page help copy', () => {
    expect(MAP_PAGE_HELP).toContain('Fit');
    expect(MAP_PAGE_HELP).toContain('Repeaters');
  });
});
