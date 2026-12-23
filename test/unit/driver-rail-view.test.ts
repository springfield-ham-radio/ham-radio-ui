import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap } from '@springfield/ham-radio-api';
import { decodeMemoryMap } from '@springfield/ham-radio-utils';
import tmD710Map from '../fixtures/kenwood/tm-d710a-settings.json' with { type: 'json' };
import {
  applyDriverRecordFilter,
  buildDriverChannelRailRows,
  buildDriverRecordRailSections,
  buildDriverSettingsRailGroups,
  settingsStructCopyChip,
  driverRailAdjacentRecordIndex,
  driverShowSpecialFilter,
  filterDriverChannelRailRows,
  filterDriverSettingsRailGroups,
  formatDriverRailCount,
  specialSubgroupLabel,
} from '../../app/utils/driver-rail-view.ts';
import { channelBindingsDecoded } from '../../app/utils/codec-driver-view.ts';
import { describeMemoryMap, filterMemoryMap } from '../../app/utils/codec-display.ts';
import {
  driverCodecFixtureConfig,
  driverCodecFixtureMemory,
} from '../../app/utils/driver-codec-dev-fixture.ts';

const tmMap = tmD710Map as RadioMemoryMap;

const specialsMap: RadioMemoryMap = {
  version: '1.0.0',
  description: 'Synthetic specials map',
  channelBindings: {
    records: 'channels',
    receiveFrequency: 'freq',
    transmitFrequency: 'freq',
    receiveTone: 'tone',
    transmitTone: 'tone',
    specials: {
      start: 1000,
      labels: ['Program scan L0', 'Program scan U0', 'Weather WX1', 'Weather WX2'],
    },
  },
  structs: [{ id: 'channels', seek: 0, count: 1100, stride: 16, fields: [{ id: 'freq', type: 'u32' }] }],
};

function loadedFixture() {
  const config = driverCodecFixtureConfig();
  const { memory } = driverCodecFixtureMemory(config);
  const decoded = decodeMemoryMap(config.memoryMap!, memory, config.memoryConfig!);

  return { decoded, channels: channelBindingsDecoded(config.memoryMap!, decoded) };
}

describe('driver-rail-view', () => {
  it('formats the regular-channel used header count', () => {
    expect(formatDriverRailCount(16, 1000)).toBe('16 of 1,000 used');
  });

  it('hides the Special segment when no specials are declared', () => {
    expect(driverShowSpecialFilter(tmMap)).toBe(false);
    expect(driverShowSpecialFilter(specialsMap)).toBe(true);
  });

  it('labels unnamed and empty records for the picker', () => {
    const { decoded, channels } = loadedFixture();
    const rows = buildDriverChannelRailRows(tmMap, channels, decoded);

    expect(rows.find((row) => row.index === 1)).toMatchObject({
      name: 'PTOWNV',
      nameVariant: 'named',
      frequencyLabel: '145.150',
    });
    expect(rows.find((row) => row.index === 2)).toMatchObject({
      name: 'Empty',
      nameVariant: 'empty',
      frequencyMuted: true,
    });
  });

  it('filters Used and All record lists and groups specials under All', () => {
    const rows = buildDriverChannelRailRows(specialsMap, [], undefined);
    const used = applyDriverRecordFilter(rows, 'used');
    const allSections = buildDriverRecordRailSections(specialsMap, applyDriverRecordFilter(rows, 'all'), 'all');

    expect(used).toHaveLength(0);
    expect(allSections[0]?.title).toBe('Channels 000–999');
    expect(allSections.some((section) => section.subgroup?.startsWith('Program scan'))).toBe(true);
    expect(specialSubgroupLabel('Program scan L0')).toBe('Program scan');
  });

  it('returns empty states when search matches nothing', () => {
    const { decoded, channels } = loadedFixture();
    const rows = buildDriverChannelRailRows(tmMap, channels, decoded);

    expect(filterDriverChannelRailRows(rows, 'rpt2')).toEqual([]);
    const settingsGroups = buildDriverSettingsRailGroups(describeMemoryMap(filterMemoryMap(tmMap, 'settings')), tmMap);

    expect(filterDriverSettingsRailGroups(settingsGroups, 'xyz')).toEqual([]);
  });

  it('steps record keyboard navigation across the visible list', () => {
    const { decoded, channels } = loadedFixture();
    const used = applyDriverRecordFilter(buildDriverChannelRailRows(tmMap, channels, decoded), 'used');

    expect(driverRailAdjacentRecordIndex(used, 1, 'up')).toBe(1);
    expect(driverRailAdjacentRecordIndex(used, undefined, 'home')).toBe(1);
  });

  it('groups settings structs with PM copy chips', () => {
    const view = describeMemoryMap(filterMemoryMap(tmMap, 'settings'));
    const groups = buildDriverSettingsRailGroups(view, tmMap);
    const pmGroup = groups.find((group) => group.label === 'PM memories');
    const pm0 = view.structs.find((struct) => struct.id === 'pm0')!;
    const dtmf = view.structs.find((struct) => struct.id === 'dtmfCodes')!;
    const vfos = view.structs.find((struct) => struct.id === 'vfos')!;

    expect(settingsStructCopyChip(tmMap, pm0)).toBe(6);
    expect(settingsStructCopyChip(tmMap, dtmf)).toBeUndefined();
    expect(settingsStructCopyChip(tmMap, vfos)).toBeUndefined();
    expect(pmGroup?.rows.find((row) => row.id === 'pm0')?.copyChip).toBe(6);
    expect(groups.find((group) => group.label === 'DTMF')?.rows.find((row) => row.id === 'dtmfCodes')?.copyChip).toBeUndefined();
    expect(pmGroup?.rows.find((row) => row.id === 'vfos')?.metaLine).toContain('10×16 B');
    expect(groups.reduce((count, group) => count + group.rows.length, 0)).toBe(21);
  });
});