import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap, RadioSettingValue } from '@springfield/ham-radio-api';
import { decodeMemoryMap } from '@springfield/ham-radio-utils';
import tmD710Map from '../fixtures/kenwood/tm-d710a-settings.json' with { type: 'json' };
import {
  buildChannelRailRows,
  buildCopySegments,
  buildGoToItems,
  buildSettingsFieldRows,
  channelBindingsDecoded,
  channelBoundStructs,
  channelRecordFieldRows,
  channelSummaryCards,
  defaultSettingsStructId,
  driverBitView,
  driverFieldTypeLabel,
  fieldRowCounts,
  filterChannelRailRows,
  recordByteCells,
  structCopyHeaderSpan,
} from '../../app/utils/codec-driver-view.ts';
import { describeMemoryMap, filterMemoryMap } from '../../app/utils/codec-display.ts';
import {
  driverCodecFixtureConfig,
  driverCodecFixtureMemory,
} from '../../app/utils/driver-codec-dev-fixture.ts';

const tmMap = tmD710Map as RadioMemoryMap;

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
    receiveFrequency: 'freq',
    transmitFrequency: 'freq',
    receiveTone: 'tone',
    transmitTone: 'tone',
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

function loadedFixture() {
  const config = driverCodecFixtureConfig();
  const { memory } = driverCodecFixtureMemory(config);
  const decoded = decodeMemoryMap(config.memoryMap!, memory, config.memoryConfig!);
  return { config, memory, decoded, channels: channelBindingsDecoded(config.memoryMap!, decoded) };
}

describe('codec-driver-view', () => {
  describe('settings', () => {
    it('opens pm0 by default on the TM-D710A settings view', () => {
      const view = describeMemoryMap(filterMemoryMap(tmMap, 'settings'));

      expect(defaultSettingsStructId(view, tmMap)).toBe('pm0');
    });

    it('labels copy segments without map profiles as Copy N without IN USE', () => {
      const view = describeMemoryMap(filterMemoryMap(tmMap, 'settings'));
      const pm0 = view.structs.find((struct) => struct.id === 'pm0')!;
      const segments = buildCopySegments(tmMap, pm0, {});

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
      expect(structCopyHeaderSpan(pmData, 0, profileMap.profiles![0])).toContain('3 copies PM0–PM2');
    });

    it('writes the pm0 header span with a short stride', () => {
      const view = describeMemoryMap(filterMemoryMap(tmMap, 'settings'));
      const pm0 = view.structs.find((struct) => struct.id === 'pm0')!;

      expect(structCopyHeaderSpan(pm0, 0)).toBe(
        '0x0350–0x0381 · 50 bytes · 6 copies · stride 0x200 (512) · spans 0x0350–0x0D81',
      );
    });

    it('decodes WX CH with type detail, menu chips, and reserved rows', () => {
      const { decoded, memory, config } = loadedFixture();
      const settingsMap = filterMemoryMap(tmMap, 'settings');
      const pm0 = describeMemoryMap(settingsMap).structs.find((struct) => struct.id === 'pm0')!;
      const rows = buildSettingsFieldRows({
        memoryMap: settingsMap,
        struct: pm0,
        copyIndex: 0,
        decoded,
        contents: memory,
        memoryConfig: config.memoryConfig,
        groupBy: 'offset',
      });
      const pf1 = rows.find((row) => row.slot.id === 'pf1key')!;
      const reserved = rows.find((row) => row.slot.id === '_unk0372')!;

      expect(pf1).toMatchObject({ decoded: 'WX CH', typeLabel: 'u8 · enum', menuNumber: 507, labelSource: 'ui' });
      expect(pf1.rawHex).toMatch(/^[0-9A-F]{2}$/);
      expect(reserved).toMatchObject({ labelSource: 'reserved', label: 'reserved · unlabeled', reserved: true, decoded: '' });
      expect(fieldRowCounts(rows)).toEqual({ fields: 50, withMenu: 45, reserved: 2 });
    });

    it('groups settings rows under their ui.group label', () => {
      const settingsMap = filterMemoryMap(tmMap, 'settings');
      const pm0 = describeMemoryMap(settingsMap).structs.find((struct) => struct.id === 'pm0')!;
      const rows = buildSettingsFieldRows({ memoryMap: settingsMap, struct: pm0, copyIndex: 0, groupBy: 'menu' });
      const sections = [...new Set(rows.map((row) => row.section))];

      expect(sections).toContain('PF Keys');
      expect(rows.findIndex((row) => row.section !== rows[0]!.section)).toBeGreaterThan(0);
    });
  });

  describe('type labels', () => {
    it('follows the spec style for storage type plus value kind', () => {
      const slot = { id: 'x', offset: 0, size: 1, reserved: false, typeLabel: 'u8' };

      expect(driverFieldTypeLabel({ id: 'x', type: 'u8', value: { kind: 'enum', options: ['a'] } } as never, slot)).toBe('u8 · enum');
      expect(driverFieldTypeLabel({ id: 'x', type: 'u8', value: { kind: 'boolean' } } as never, slot)).toBe('u8 · boolean');
      expect(driverFieldTypeLabel({ id: 'x', type: 'u32', value: { kind: 'integer' } } as never, slot)).toBe('u32 LE');
      expect(driverFieldTypeLabel({ id: 'x', type: 'bits', width: 4, value: { kind: 'enum', options: ['a'] } } as never, slot)).toBe('bits:4 · enum');
      expect(driverFieldTypeLabel({ id: 'x', type: 'u8', value: { kind: 'ascii', length: 8 } } as never, slot)).toBe('ascii × 8');
      expect(driverFieldTypeLabel({ id: 'x', type: 'u8' } as never, slot)).toBe('u8');
    });
  });

  describe('channels', () => {
    it('lists records, flags, and names as channel-bound structs', () => {
      const view = describeMemoryMap(filterMemoryMap(tmMap, 'channels'));

      expect(channelBoundStructs(view).map((struct) => struct.id)).toEqual(['flags', 'channels', 'names']);
    });

    it('builds Go to items from channelBindings.specials only', () => {
      expect(buildGoToItems(specialsMap)).toEqual([
        { index: 1000, label: 'Call' },
        { index: 1001, label: 'WX' },
      ]);
      expect(buildGoToItems(tmMap)).toEqual([]);
    });

    it('lists every record for All and only decoded records for Used', () => {
      const { decoded, channels } = loadedFixture();
      const all = buildChannelRailRows(tmMap, channels, false, decoded);
      const used = buildChannelRailRows(tmMap, channels, true, decoded);

      expect(all).toHaveLength(1032);
      expect(used.map((row) => [row.numberLabel, row.name, row.frequencyLabel])).toEqual([
        ['001', 'PTOWNV', '145.150 MHz'],
      ]);
      expect(filterChannelRailRows(all, 'ptown').map((row) => row.index)).toEqual([1]);
    });

    it('shows ids without ui.label as muted ids and formats bound frequencies', () => {
      const { decoded, memory, config } = loadedFixture();
      const rows = channelRecordFieldRows({ memoryMap: tmMap, index: 1, decoded, contents: memory, memoryConfig: config.memoryConfig });
      const byId = (structId: string, id: string) => rows.find((row) => row.structId === structId && row.slot.id === id)!;

      expect(byId('channels', 'freq')).toMatchObject({ labelSource: 'id', decoded: '145.150 MHz', typeLabel: 'u32 LE' });
      expect(byId('channels', 'mode')).toMatchObject({ labelSource: 'ui', label: 'Mode', typeLabel: 'u8 · enum' });
      expect(byId('channels', '_tmode_hi')).toMatchObject({ labelSource: 'reserved', reserved: true, bytesLabel: '1 bit' });
      expect(byId('channels', 'duplex')).toMatchObject({ offsetLabel: '+6.3–0', typeLabel: 'bits:4 · enum', bytesLabel: '4 bits' });
      expect(byId('names', 'name')).toMatchObject({ decoded: 'PTOWNV', typeLabel: 'ascii × 8' });
      expect(byId('flags', 'lockout').labelSource).toBe('ui');
    });

    it('projects the tone card through the shared tone formatter', () => {
      const { channels } = loadedFixture();
      const cards = channelSummaryCards(tmMap, channels, 1);

      expect(cards.slice(0, 3)).toEqual([
        { label: 'Receive', value: '145.150 MHz' },
        { label: 'Transmit', value: '144.550 MHz (−0.600)' },
        { label: 'Tone', value: 'None' },
      ]);
      expect(cards.find((card) => card.label === 'Scan skip')?.menu).toBe('Menu 202 LOCKOUT');
    });

    it('outlines every byte of a packed field and opens the bit view for it', () => {
      const { memory, config } = loadedFixture();
      const channelsStruct = describeMemoryMap(tmMap).structs.find((struct) => struct.id === 'channels')!;
      const cells = recordByteCells({
        struct: channelsStruct,
        copyIndex: 1,
        contents: memory,
        memoryConfig: config.memoryConfig,
        selectedFieldId: 'duplex',
      });

      expect(cells.filter((cell) => cell.selected).map((cell) => cell.offset)).toEqual([6]);
      expect(cells.find((cell) => cell.offset === 15)?.reserved).toBe(true);
      expect(cells.find((cell) => cell.offset === 0)?.reserved).toBe(false);

      const bits = driverBitView({ struct: channelsStruct, copyIndex: 1, fieldId: 'duplex', cells });

      expect(bits).toMatchObject({ offset: 6, address: 0x1716 });
      expect(bits?.slots.map((slot) => slot.id)).toEqual(['_tmode_hi', 'tone_mode', 'ctcss_mode', 'dtcs_mode', 'duplex']);
      expect(driverBitView({ struct: channelsStruct, copyIndex: 1, fieldId: 'freq', cells })).toBeUndefined();
    });

    it('hatches 0xFF padding inside ascii names', () => {
      const { memory, config } = loadedFixture();
      const names = describeMemoryMap(tmMap).structs.find((struct) => struct.id === 'names')!;
      const cells = recordByteCells({ struct: names, copyIndex: 1, contents: memory, memoryConfig: config.memoryConfig });

      expect(cells.map((cell) => cell.padding)).toEqual([false, false, false, false, false, false, true, true]);
    });
  });
});
