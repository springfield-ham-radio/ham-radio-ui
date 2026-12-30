import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RadioZone } from '@springfield/ham-radio-api';
import { memoryMapChannelDisplayLabel } from '@springfield/ham-radio-utils';
import { describe, expect, it } from 'vitest';
import { dm32uvChannelMap } from '../helpers/dm32uv-image.ts';
import {
  applyZoneFilterToRows,
  showUnassignedZoneFilter,
  ZONE_FILTER_ALL,
  ZONE_FILTER_UNASSIGNED,
  zoneFilterSelectItems,
  zoneFilterValue,
} from '../../app/utils/radio-zone-filter.ts';

type Row = { channelNumber: number; name: string };

const zones: RadioZone[] = [
  { zoneNumber: 0, name: 'Alpha', channels: [0, 84] },
  { zoneNumber: 1, name: 'Empty', channels: [] },
];

const rows: Row[] = [
  { channelNumber: 0, name: 'CH-1' },
  { channelNumber: 84, name: '' },
  { channelNumber: 10, name: 'Lone' },
];

describe('radio-zone-filter', () => {
  it('builds select items with empty zones at count zero', () => {
    const items = zoneFilterSelectItems(zones, [0, 84, 10]);
    expect(items.map((item) => item.label)).toEqual([
      'All channels',
      'Alpha (2)',
      'Empty (0)',
      'Unassigned',
    ]);
  });

  it('hides Unassigned when every programmed channel is in a zone', () => {
    const programmedOnlyInAlpha: RadioZone[] = [{ zoneNumber: 0, name: 'A', channels: [0, 84] }];
    expect(showUnassignedZoneFilter(programmedOnlyInAlpha, [0, 84])).toBe(false);
  });

  it('orders zone rows and assigns in-zone positions', () => {
    const filtered = applyZoneFilterToRows(rows, zoneFilterValue(0), zones, dm32uvChannelMap);
    expect(filtered.map((entry) => entry.zonePosition)).toEqual([1, 2]);
    expect(filtered[0]?.row.name).toBe('CH-1');
    expect(filtered[1]?.memorySlotLabel).toBe(
      memoryMapChannelDisplayLabel(dm32uvChannelMap, 84),
    );
  });

  it('lists zone names on All channels and unassigned rows on Unassigned', () => {
    const all = applyZoneFilterToRows(rows, ZONE_FILTER_ALL, zones, dm32uvChannelMap);
    expect(all.find((entry) => entry.row.channelNumber === 0)?.zoneLabel).toBe('Alpha');
    expect(all.find((entry) => entry.row.channelNumber === 10)?.zoneLabel).toBe('—');

    const unassigned = applyZoneFilterToRows(rows, ZONE_FILTER_UNASSIGNED, zones, dm32uvChannelMap);
    expect(unassigned.map((entry) => entry.row.channelNumber)).toEqual([10]);
  });
});

describe('memoryMapChannelDisplayLabel on fixtures', () => {
  it('uses 1-based labels on DM-32UV and 0-based on UV-5R settings map', () => {
    const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/baofeng');
    const uv5r = JSON.parse(readFileSync(join(fixtureRoot, 'uv5r-settings.json'), 'utf8'));
    expect(memoryMapChannelDisplayLabel(dm32uvChannelMap, 0)).toBe('1');
    expect(memoryMapChannelDisplayLabel(dm32uvChannelMap, 84)).toBe('85');
    expect(memoryMapChannelDisplayLabel(uv5r, 5)).toBe('5');
  });
});