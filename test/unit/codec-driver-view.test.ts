import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap, RadioSettingValue } from '@springfield/ham-radio-api';
import tmD710Map from '../fixtures/kenwood/tm-d710a-settings.json' with { type: 'json' };
import {
  buildChannelRailRows,
  buildCopySegments,
  buildGoToItems,
  defaultSettingsStructId,
} from '../../app/utils/codec-driver-view.ts';
import { describeMemoryMap, filterMemoryMap } from '../../app/utils/codec-display.ts';

const profileMap: RadioMemoryMap = {
  version: '1.0.0',
  description: 'Synthetic profile map',
  profiles: [
    {
      id: 'pm',
      label: 'Programmable Memory',
      structs: ['pmData'],
      slots: ['PM0', 'PM1', 'PM2'],
      activeField: 'block.pmrecall',
      nameSource: { struct: 'pmNames', field: 'pmname', startIndex: 1 },
    },
  ],
  structs: [
    {
      id: 'block',
      seek: 0,
      fields: [{ id: 'pmrecall', type: 'u8' }],
    },
    {
      id: 'pmData',
      seek: 16,
      count: 3,
      stride: 8,
      fields: [{ id: 'tone', type: 'u8' }],
    },
  ],
};

const specialsMap: RadioMemoryMap = {
  version: '1.0.0',
  description: 'Synthetic specials map',
  channelBindings: {
    records: 'channels',
    specials: { start: 1000, labels: ['Call', 'WX'] },
  },
  structs: [
    {
      id: 'channels',
      seek: 0,
      count: 4,
      stride: 16,
      fields: [{ id: 'freq', type: 'u32' }],
    },
  ],
};

describe('codec-driver-view', () => {
  it('opens pm0 by default on the TM-D710A settings view', () => {
    const view = describeMemoryMap(filterMemoryMap(tmD710Map as RadioMemoryMap, 'settings'));

    expect(defaultSettingsStructId(view, tmD710Map as RadioMemoryMap)).toBe('pm0');
  });

  it('labels copy segments without map profiles as Copy N without IN USE', () => {
    const view = describeMemoryMap(filterMemoryMap(tmD710Map as RadioMemoryMap, 'settings'));
    const pm0 = view.structs.find((struct) => struct.id === 'pm0');

    expect(pm0).toBeTruthy();
    const segments = buildCopySegments(tmD710Map as RadioMemoryMap, pm0!, {});

    expect(segments).toHaveLength(6);
    expect(segments.map((segment) => segment.label)).toEqual([
      'Copy 0',
      'Copy 1',
      'Copy 2',
      'Copy 3',
      'Copy 4',
      'Copy 5',
    ]);
    expect(segments.every((segment) => segment.inUse === false)).toBe(true);
  });

  it('drives copy labels and IN USE from declared profiles', () => {
    const view = describeMemoryMap(profileMap);
    const pmData = view.structs.find((struct) => struct.id === 'pmData')!;
    const settings: Record<string, RadioSettingValue> = {
      block: { pmrecall: 1 },
      pmData: [{ tone: 1 }, { tone: 2 }, { tone: 3 }],
    };
    const segments = buildCopySegments(profileMap, pmData, settings);

    expect(segments[1]?.inUse).toBe(true);
    expect(segments[1]?.label).toContain('PM1');
    expect(segments[0]?.inUse).toBe(false);
  });

  it('builds Go to items from channelBindings.specials only', () => {
    expect(buildGoToItems(specialsMap, [])).toEqual([
      { index: 1000, label: 'Call' },
      { index: 1001, label: 'WX' },
    ]);
    expect(buildGoToItems(tmD710Map as RadioMemoryMap, [])).toEqual([]);
  });

  it('filters channel rail rows when Used is enabled', () => {
    const map = tmD710Map as RadioMemoryMap;
    const channels = [
      { channelNumber: 0, radioChannel: 'empty' as const, settings: {} },
      {
        channelNumber: 1,
        radioChannel: { name: 'PTOWNV', receiveFrequency: 145_150_000, transmitFrequency: 0 },
        settings: {},
      },
    ];
    const decoded = { channels: [null, { freq: 1 }] } as Record<string, RadioSettingValue>;
    const rowsAll = buildChannelRailRows(map, channels, false, decoded);
    const rowsUsed = buildChannelRailRows(map, channels, true, decoded);

    expect(rowsAll.length).toBe(2);
    expect(rowsUsed.length).toBe(1);
    expect(rowsUsed[0]?.name).toBe('PTOWNV');
    expect(rowsUsed[0]?.frequencyLabel).toBe('145.150 MHz');
  });
});