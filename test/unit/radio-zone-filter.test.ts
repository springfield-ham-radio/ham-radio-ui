import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RadioZone } from '@springfield/ham-radio-api';
import { memoryMapChannelDisplayLabel } from '@springfield/ham-radio-utils';
import { describe, expect, it } from 'vitest';
import { dm32uvChannelMap } from '../helpers/dm32uv-image.ts';
import {
  applyZoneFilterToRows,
  ZONE_FILTER_ALL,
  ZONE_FILTER_UNASSIGNED,
  zoneFilterSelectItems,
  zoneFilterValue,
} from '../../app/utils/radio-zone-filter.ts';
import { matchesRadioMemorySearch } from '../../app/utils/radio-memory-search.ts';
import { moveProgrammedChannel } from '../../app/utils/channel-edit.ts';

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
    expect(zoneFilterSelectItems(programmedOnlyInAlpha, [0, 84]).map((item) => item.label)).toEqual([
      'All channels',
      'A (2)',
    ]);
  });

  it('orders zone rows and assigns in-zone positions', () => {
    const reversed: RadioZone[] = [{ zoneNumber: 0, name: 'Alpha', channels: [84, 5, 0] }];
    const filtered = applyZoneFilterToRows(rows, zoneFilterValue(0), reversed);
    expect(filtered.map((entry) => [entry.row.channelNumber, entry.zonePosition])).toEqual([
      [84, 1],
      [0, 2],
    ]);
  });

  it('lists zone names on All channels and unassigned rows on Unassigned', () => {
    const all = applyZoneFilterToRows(rows, ZONE_FILTER_ALL, zones);
    expect(all.find((entry) => entry.row.channelNumber === 0)?.zoneLabel).toBe('Alpha');
    expect(all.find((entry) => entry.row.channelNumber === 10)?.zoneLabel).toBe('—');

    const unassigned = applyZoneFilterToRows(rows, ZONE_FILTER_UNASSIGNED, zones);
    expect(unassigned.map((entry) => entry.row.channelNumber)).toEqual([10]);
  });
});

describe('radio memory search with zones and display numbers', () => {
  const row = {
    channelNumber: 84,
    slotLabel: '85',
    memorySlotLabel: '85',
    zoneLabel: 'Alpha',
    name: '',
    transmit: '',
    receive: '',
    txTone: '',
    rxTone: '',
    band: '',
    extras: {},
  };

  it('matches the zone name and the displayed slot, not the internal index', () => {
    expect(matchesRadioMemorySearch(row, 'alpha')).toBe(true);
    expect(matchesRadioMemorySearch(row, '85')).toBe(true);
    expect(matchesRadioMemorySearch(row, '84')).toBe(false);
  });

  it('keeps the internal number searchable without a display label', () => {
    expect(matchesRadioMemorySearch({ ...row, slotLabel: undefined, memorySlotLabel: undefined }, '84')).toBe(true);
  });
});

describe('move refusal uses display numbers', () => {
  it('names the 1-based slot on DM-32UV and the raw slot without a map', () => {
    const full = [0, 1].map((channelNumber) => ({ channelNumber, radioChannel: { name: `C${channelNumber}` } }));
    expect(moveProgrammedChannel(full as never, 0, 1, 2, 'default', dm32uvChannelMap).refused).toBe(
      'No free memory slot after 2. Clear a slot or choose another destination.',
    );
    expect(moveProgrammedChannel(full as never, 0, 1, 2).refused).toBe(
      'No free memory slot after 1. Clear a slot or choose another destination.',
    );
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