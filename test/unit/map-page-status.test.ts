import { describe, expect, it } from 'vitest';
import {
  MAP_PAGE_HELP,
  mapNotPlottedBadge,
  mapNotPlottedItemCount,
  mapNotPlottedItems,
  mapPlottedPillLabel,
  mapPlottedContactCount,
  mapTotalPlottedCount,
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

  it('should format the plotted pill label from total count', () => {
    expect(mapPlottedPillLabel(mapTotalPlottedCount({
      repeaters: 8,
      channels: 16,
      contacts: 42,
      stations: 0,
      aprs: 0,
      tripStops: 0,
    }))).toBe('66 items plotted');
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

    expect(mapNotPlottedBadge(3)).toEqual({
      label: '3 not plotted',
      color: 'warning',
      icon: 'i-lucide-map-pin-off',
    });

    expect(mapNotPlottedBadge(1)).toEqual({
      label: 'Not plotted',
      color: 'warning',
      icon: 'i-lucide-map-pin-off',
    });
  });

  it('should build not-plotted list items with deep links', () => {
    expect(
      mapNotPlottedItems({
        repeaterUnlocated: 0,
        channelUnlocated: 0,
        contactUnmapped: 2,
        stationHomeUnlocated: false,
        stationOtherUnlocated: 0,
      }),
    ).toEqual([
      expect.objectContaining({
        key: 'contacts',
        to: '/log',
        linkLabel: 'Open Log',
      }),
    ]);
  });

  it('should expose stable page help copy', () => {
    expect(MAP_PAGE_HELP).toContain('Quick Search');
    expect(MAP_PAGE_HELP).toContain('repeaters');
  });
});