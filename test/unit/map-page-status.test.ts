import { describe, expect, it } from 'vitest';
import {
  MAP_PAGE_HELP,
  mapNotPlottedBadge,
  mapPageStatusLine,
} from '../../app/utils/map-page-status.ts';

describe('map page status', () => {
  it('should format plotted layer counts', () => {
    expect(mapPageStatusLine(8, 16, 42)).toBe('8 repeaters · 16 channels · 42 contacts plotted');
  });

  it('should build a not-plotted header badge from messages', () => {
    expect(mapNotPlottedBadge([])).toBeUndefined();
    expect(mapNotPlottedBadge(['3 repeaters lack coordinates'])).toEqual({
      label: 'Not plotted',
      color: 'warning',
      icon: 'i-lucide-map-pin-off',
      tooltip: '3 repeaters lack coordinates',
    });
    expect(mapNotPlottedBadge(['3 repeaters lack coordinates', '2 contacts have no grid'])?.label).toBe(
      '2 not plotted',
    );
  });

  it('should expose stable page help copy', () => {
    expect(MAP_PAGE_HELP).toContain('Repeaters');
  });
});
