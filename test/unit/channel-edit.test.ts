import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CTCSS,
  DCS,
  Frequency,
  type RadioMemoryConfig,
  type RadioMemoryMap,
  type RadioModelId,
  type RadioProgram,
  type RadioProgrammedChannel,
  RadioToneType,
} from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { createMemoryMapCodec, structInstanceAddress } from '@springfield/ham-radio-utils';
import { MockLogLayer } from 'loglayer';
import {
  applyChannelPatch,
  availableChannelNumbers,
  channelSlotsAfterLastOccupied,
  channelCapacity,
  channelFieldEditor,
  channelNameMaxLength,
  channelPatchFromLibrary,
  createProgrammedChannel,
  assignLibraryChannelsToSlots,
  describeLibrarySlotAssignment,
  formatFrequencyMHz,
  keyToTone,
  nextAvailableChannelNumber,
  parseChannelFieldValue,
  frequencyMHzFieldError,
  parseFrequencyMHz,
  defaultRepeaterOffsetHz,
  patchFromDuplex,
  moveProgrammedChannel,
  moveProgrammedChannels,
  reorderProgrammedChannels,
  serializeChannelFieldValue,
  toneToKey,
} from '../../app/utils/channel-edit.ts';

const sampleMap: RadioMemoryMap = {
  version: '1.0.0',
  channelBindings: {
    records: 'channels',
    names: 'names',
    nameField: 'name',
    receiveFrequency: 'rxfreq',
    transmitFrequency: 'txfreq',
    receiveTone: 'rxtone',
    transmitTone: 'txtone',
  },
  structs: [
    {
      id: 'channels',
      seek: 0,
      count: 128,
      stride: 16,
      fields: [],
    },
    {
      id: 'names',
      seek: '0x1000',
      count: 128,
      stride: 16,
      fields: [{ id: 'name', type: 'u8', value: { kind: 'ascii', length: 7 } }],
    },
  ],
};

function programmedChannel(overrides: Partial<RadioProgrammedChannel> = {}): RadioProgrammedChannel {
  return {
    channelNumber: 3,
    radioChannel: {
      name: 'TEST',
      receiveFrequency: Frequency(146_520_000),
      transmitFrequency: Frequency(146_520_000),
      receiveTone: { tone: 0, type: RadioToneType.CTCSS },
      transmitTone: { tone: CTCSS.TONE_88_5, type: RadioToneType.CTCSS },
    },
    settings: {
      lowpower: 0,
      wide: true,
      scan: true,
      isuhf: false,
      transmitPower: 5,
      mode: 'FM',
      skip: '',
    },
    ...overrides,
  };
}

describe('formatFrequencyMHz', () => {
  it('formats hertz as four-decimal MHz', () => {
    expect(formatFrequencyMHz(146_520_000)).toBe('146.5200');
  });

  it('returns an empty string for missing frequencies', () => {
    expect(formatFrequencyMHz(undefined)).toBe('');
  });
});

describe('parseFrequencyMHz', () => {
  it('parses MHz text to hertz', () => {
    expect(parseFrequencyMHz('146.52')).toBe(146_520_000);
    expect(parseFrequencyMHz('146.5200')).toBe(146_520_000);
  });

  it('returns undefined for blank or invalid input', () => {
    expect(parseFrequencyMHz('')).toBe(undefined);
    expect(parseFrequencyMHz('abc')).toBe(undefined);
    expect(parseFrequencyMHz('0')).toBe(undefined);
  });

  it('requires a frequency in megahertz', () => {
    expect(frequencyMHzFieldError('')).toBe('Enter a frequency in MHz');
    expect(frequencyMHzFieldError('abc')).toBe('Enter a frequency in MHz');
    expect(frequencyMHzFieldError('146')).toBeUndefined();
  });
});

describe('tone keys', () => {
  it('round-trips none, CTCSS, and DCS tones', () => {
    expect(keyToTone(toneToKey({ tone: 0, type: RadioToneType.CTCSS }))).toEqual({
      tone: 0,
      type: RadioToneType.CTCSS,
    });
    expect(toneToKey({ tone: CTCSS.TONE_88_5, type: RadioToneType.CTCSS })).toBe('ctcss:885');
    expect(keyToTone('ctcss:885')).toEqual({ tone: 885, type: RadioToneType.CTCSS });
    expect(toneToKey({ tone: DCS.D023, type: RadioToneType.DCS })).toBe('dcs:23');
    expect(keyToTone('dcs:23')).toEqual({ tone: 23, type: RadioToneType.DCS });
    expect(keyToTone('none')).toEqual({ tone: 0, type: RadioToneType.CTCSS });
  });
});

describe('channelNameMaxLength', () => {
  it('reads the ASCII name length from the memory map', () => {
    expect(channelNameMaxLength(sampleMap)).toBe(7);
  });
});

describe('channelCapacity', () => {
  it('reads the records struct count', () => {
    expect(channelCapacity(sampleMap)).toBe(128);
    expect(channelCapacity(undefined)).toBe(0);
  });
});

describe('availableChannelNumbers', () => {
  it('returns unused slots in ascending index order', () => {
    expect(availableChannelNumbers([0, 1, 3], 8)).toEqual([2, 4, 5, 6, 7]);
    expect(availableChannelNumbers([], 3)).toEqual([0, 1, 2]);
    expect(availableChannelNumbers([0, 1], 2)).toEqual([]);
  });
});

describe('channelSlotsAfterLastOccupied', () => {
  it('fills slots after the highest occupied index before wrapping', () => {
    expect(channelSlotsAfterLastOccupied([0, 1, 3], 8)).toEqual([4, 5, 6, 7, 2]);
    expect(nextAvailableChannelNumber([0, 1, 3], 8)).toBe(4);
    expect(nextAvailableChannelNumber([0, 1, 7], 8)).toBe(2);
    expect(nextAvailableChannelNumber([], 8)).toBe(0);
    expect(nextAvailableChannelNumber([0, 1, 2, 3, 4, 5, 6, 7], 8)).toBe(undefined);
    expect(nextAvailableChannelNumber([], 0)).toBe(undefined);
  });

  it('assigns multiple library rows across the tail and wrapped holes', () => {
    expect(channelSlotsAfterLastOccupied([0, 5], 8, 3)).toEqual([6, 7, 1]);
  });
});

describe('reorderProgrammedChannels', () => {
  function namedChannel(channelNumber: number, name: string): RadioProgrammedChannel {
    return programmedChannel({
      channelNumber,
      radioChannel: {
        name,
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_520_000),
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
      },
    });
  }

  function namesBySlot(channels: RadioProgrammedChannel[]): Record<number, string> {
    return Object.fromEntries(
      channels.map((channel) => {
        const name = typeof channel.radioChannel === 'object' ? channel.radioChannel.name : channel.radioChannel;
        return [channel.channelNumber, name];
      }),
    );
  }

  it('moves channel data among occupied slots and keeps those slot numbers', () => {
    const original = [namedChannel(0, 'ALPHA'), namedChannel(1, 'BRAVO'), namedChannel(5, 'CHARLIE')];
    const result = reorderProgrammedChannels(original, 2, 0);

    expect(namesBySlot(result.channels)).toEqual({
      0: 'CHARLIE',
      1: 'ALPHA',
      5: 'BRAVO',
    });
    expect(result.previousToNext.get(5)).toBe(0);
    expect(result.previousToNext.get(0)).toBe(1);
    expect(result.previousToNext.get(1)).toBe(5);
    expect(namesBySlot(original)).toEqual({
      0: 'ALPHA',
      1: 'BRAVO',
      5: 'CHARLIE',
    });
  });

  it('moves a channel down the occupied list', () => {
    const result = reorderProgrammedChannels(
      [namedChannel(0, 'ALPHA'), namedChannel(1, 'BRAVO'), namedChannel(2, 'CHARLIE')],
      0,
      2,
    );

    expect(namesBySlot(result.channels)).toEqual({
      0: 'BRAVO',
      1: 'CHARLIE',
      2: 'ALPHA',
    });
  });

  it('returns the original list when the drop index does not move the row', () => {
    const original = [namedChannel(0, 'ALPHA'), namedChannel(4, 'BRAVO')];
    const result = reorderProgrammedChannels(original, 1, 1);

    expect(result.channels).toBe(original);
    expect(result.previousToNext.size).toBe(0);
  });

  it('returns the original list when an index is out of range', () => {
    const original = [namedChannel(0, 'ALPHA')];

    expect(reorderProgrammedChannels(original, -1, 0).channels).toBe(original);
    expect(reorderProgrammedChannels(original, 0, 3).channels).toBe(original);
  });

  it('leaves unresolved channel records in their original slots', () => {
    const unresolved: RadioProgrammedChannel = {
      channelNumber: 3,
      radioChannel: 'SKIP',
    };
    const result = reorderProgrammedChannels([namedChannel(0, 'ALPHA'), unresolved, namedChannel(1, 'BRAVO')], 1, 0);

    expect(namesBySlot(result.channels)).toEqual({
      0: 'BRAVO',
      1: 'ALPHA',
      3: 'SKIP',
    });
  });

  it('drops into a gap at the first empty slot when capacity is set', () => {
    const original = [
      namedChannel(0, 'CH0'),
      namedChannel(1, 'CH1'),
      namedChannel(2, 'CH2'),
      namedChannel(3, 'CH3'),
      namedChannel(4, 'CH4'),
      namedChannel(5, 'CH5'),
      namedChannel(10, 'CH10'),
      namedChannel(11, 'CH11'),
      namedChannel(12, 'CH12'),
      namedChannel(13, 'WX'),
    ];
    const result = reorderProgrammedChannels(original, 9, 6, 128);

    expect(namesBySlot(result.channels)).toEqual({
      0: 'CH0',
      1: 'CH1',
      2: 'CH2',
      3: 'CH3',
      4: 'CH4',
      5: 'CH5',
      6: 'WX',
      10: 'CH10',
      11: 'CH11',
      12: 'CH12',
    });
    expect(result.previousToNext.size).toBe(1);
    expect(result.previousToNext.get(13)).toBe(6);
    expect(namesBySlot(original)).toEqual({
      0: 'CH0',
      1: 'CH1',
      2: 'CH2',
      3: 'CH3',
      4: 'CH4',
      5: 'CH5',
      10: 'CH10',
      11: 'CH11',
      12: 'CH12',
      13: 'WX',
    });
  });

  it('still permutes when there is no empty slot between new neighbors', () => {
    const result = reorderProgrammedChannels(
      [namedChannel(0, 'ALPHA'), namedChannel(1, 'BRAVO'), namedChannel(5, 'CHARLIE')],
      2,
      0,
      8,
    );

    expect(namesBySlot(result.channels)).toEqual({
      0: 'CHARLIE',
      1: 'ALPHA',
      5: 'BRAVO',
    });
  });

  it('fills the trailing gap when dropped at the end with capacity', () => {
    const result = reorderProgrammedChannels(
      [namedChannel(0, 'ALPHA'), namedChannel(1, 'BRAVO'), namedChannel(2, 'CHARLIE')],
      0,
      2,
      8,
    );

    expect(namesBySlot(result.channels)).toEqual({
      1: 'BRAVO',
      2: 'CHARLIE',
      3: 'ALPHA',
    });
    expect(result.previousToNext.get(0)).toBe(3);
  });

  it('skips hidden records when choosing the first empty slot in a gap', () => {
    const unresolved: RadioProgrammedChannel = {
      channelNumber: 1,
      radioChannel: 'SKIP',
    };
    const result = reorderProgrammedChannels(
      [namedChannel(0, 'ALPHA'), namedChannel(5, 'BRAVO'), namedChannel(8, 'CHARLIE'), unresolved],
      2,
      1,
      16,
    );

    expect(namesBySlot(result.channels)).toEqual({
      0: 'ALPHA',
      1: 'SKIP',
      2: 'CHARLIE',
      5: 'BRAVO',
    });
    expect(result.previousToNext.get(8)).toBe(2);
  });
});

describe('moveProgrammedChannel', () => {
  function namedChannel(channelNumber: number, name: string): RadioProgrammedChannel {
    return programmedChannel({
      channelNumber,
      radioChannel: {
        name,
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_520_000),
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
      },
    });
  }

  it('moves a channel into an empty slot', () => {
    const original = [namedChannel(0, 'ALPHA'), namedChannel(5, 'BRAVO')];
    const result = moveProgrammedChannel(original, 5, 3, 8);

    expect(result.channels.map((channel) => channel.channelNumber)).toEqual([0, 3]);
    expect(result.previousToNext.get(5)).toBe(3);
    expect(result.channels).not.toBe(original);
    expect(original.map((channel) => channel.channelNumber)).toEqual([0, 5]);
  });

  it('inserts at an occupied slot and shifts the occupant into the next empty slot', () => {
    const result = moveProgrammedChannel(
      [namedChannel(0, 'ALPHA'), namedChannel(3, 'BRAVO')],
      0,
      3,
      8,
    );

    expect(result.previousToNext.get(0)).toBe(3);
    expect(result.previousToNext.get(3)).toBe(4);
    expect(
      Object.fromEntries(
        result.channels.map((channel) => {
          const name = typeof channel.radioChannel === 'object' ? channel.radioChannel.name : channel.radioChannel;
          return [channel.channelNumber, name];
        }),
      ),
    ).toEqual({
      3: 'ALPHA',
      4: 'BRAVO',
    });
  });

  it('shifts a contiguous block across several slots until a gap', () => {
    const channels = [
      namedChannel(0, 'CH0'),
      namedChannel(1, 'CH1'),
      namedChannel(2, 'CH2'),
      namedChannel(10, 'CH10'),
    ];
    const result = moveProgrammedChannel(channels, 10, 1, 16);

    expect(result.refused).toBeUndefined();
    expect(result.previousToNext.get(10)).toBe(1);
    expect(result.previousToNext.get(1)).toBe(2);
    expect(result.previousToNext.get(2)).toBe(3);
    expect(
      Object.fromEntries(
        result.channels.map((channel) => {
          const name = typeof channel.radioChannel === 'object' ? channel.radioChannel.name : channel.radioChannel;
          return [channel.channelNumber, name];
        }),
      ),
    ).toEqual({
      0: 'CH0',
      1: 'CH10',
      2: 'CH1',
      3: 'CH2',
    });
  });

  it('stops shifting at the first gap without moving channels beyond it', () => {
    const channels = [
      namedChannel(0, 'CH0'),
      namedChannel(1, 'CH1'),
      namedChannel(2, 'CH2'),
      namedChannel(4, 'CH4'),
    ];
    const result = moveProgrammedChannel(channels, 4, 0, 8);

    expect(result.previousToNext.get(4)).toBe(0);
    expect(result.previousToNext.get(0)).toBe(1);
    expect(result.previousToNext.get(1)).toBe(2);
    expect(result.previousToNext.get(2)).toBe(3);
    expect(result.channels.find((channel) => channel.channelNumber === 0)?.radioChannel).toMatchObject({ name: 'CH4' });
    expect(result.channels.find((channel) => channel.channelNumber === 3)?.radioChannel).toMatchObject({ name: 'CH2' });
  });

  it('refuses when no empty slot exists after the insertion point', () => {
    const channels = [namedChannel(0, 'A'), namedChannel(1, 'B'), namedChannel(2, 'C')];
    const result = moveProgrammedChannel(channels, 0, 2, 3);

    expect(result.refused).toBe('No free memory slot after 2. Clear a slot or choose another destination.');
    expect(result.previousToNext.size).toBe(0);
    expect(result.channels).toBe(channels);
  });

  it('shifts an unresolved record at the target slot', () => {
    const unresolved: RadioProgrammedChannel = {
      channelNumber: 2,
      radioChannel: 'SKIP',
    };
    const result = moveProgrammedChannel([namedChannel(0, 'ALPHA'), unresolved], 0, 2, 8);

    expect(result.previousToNext.get(0)).toBe(2);
    expect(result.previousToNext.get(2)).toBe(3);
    expect(result.channels.find((channel) => channel.channelNumber === 2)?.radioChannel).toMatchObject({ name: 'ALPHA' });
    expect(result.channels.find((channel) => channel.channelNumber === 3)?.radioChannel).toBe('SKIP');
  });

  it('rejects out-of-range destinations and same-number no-ops', () => {
    const original = [namedChannel(1, 'ALPHA')];

    expect(moveProgrammedChannel(original, 1, 1, 8).channels).toBe(original);
    expect(moveProgrammedChannel(original, 1, -1, 8).channels).toBe(original);
    expect(moveProgrammedChannel(original, 1, 8, 8).channels).toBe(original);
    expect(moveProgrammedChannel(original, 9, 2, 8).channels).toBe(original);
  });
});

describe('moveProgrammedChannels', () => {
  function namedChannel(channelNumber: number, name: string): RadioProgrammedChannel {
    return programmedChannel({
      channelNumber,
      radioChannel: {
        name,
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_520_000),
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
      },
    });
  }

  function namesBySlot(channels: RadioProgrammedChannel[]): Record<number, string> {
    return Object.fromEntries(
      channels.map((channel) => {
        const name = typeof channel.radioChannel === 'object' ? channel.radioChannel.name : channel.radioChannel;
        return [channel.channelNumber, name];
      }),
    );
  }

  it('packs selected rows contiguously in current slot order', () => {
    const result = moveProgrammedChannels(
      [namedChannel(0, 'A'), namedChannel(2, 'B'), namedChannel(5, 'C'), namedChannel(7, 'D')],
      [5, 0, 2],
      3,
      10,
    );

    expect(result.refused).toBeUndefined();
    expect(result.previousToNext.get(0)).toBe(3);
    expect(result.previousToNext.get(2)).toBe(4);
    expect(result.previousToNext.get(5)).toBe(5);
    expect(namesBySlot(result.channels)).toEqual({
      3: 'A',
      4: 'B',
      5: 'C',
      7: 'D',
    });
  });

  it('inserts a packed block and shifts occupied slots upward until a gap', () => {
    const result = moveProgrammedChannels(
      [namedChannel(0, 'A'), namedChannel(1, 'B'), namedChannel(2, 'C'), namedChannel(4, 'D'), namedChannel(6, 'E')],
      [4, 6],
      0,
      10,
    );

    expect(result.refused).toBeUndefined();
    expect(result.previousToNext.get(4)).toBe(0);
    expect(result.previousToNext.get(6)).toBe(1);
    expect(result.previousToNext.get(0)).toBe(2);
    expect(result.previousToNext.get(1)).toBe(3);
    expect(result.previousToNext.get(2)).toBe(4);
    expect(namesBySlot(result.channels)).toEqual({
      0: 'D',
      1: 'E',
      2: 'A',
      3: 'B',
      4: 'C',
    });
  });

  it('treats string-record slots as occupied and never overwrites them', () => {
    const unresolved: RadioProgrammedChannel = {
      channelNumber: 3,
      radioChannel: 'SKIP',
    };
    const result = moveProgrammedChannels(
      [namedChannel(0, 'A'), namedChannel(1, 'B'), unresolved, namedChannel(5, 'C')],
      [0, 1],
      3,
      8,
    );

    expect(result.refused).toBeUndefined();
    expect(result.previousToNext.get(0)).toBe(3);
    expect(result.previousToNext.get(1)).toBe(4);
    expect(result.previousToNext.get(3)).toBe(5);
    expect(result.channels.find((channel) => channel.channelNumber === 5)?.radioChannel).toBe('SKIP');
    expect(namesBySlot(result.channels.filter((channel) => typeof channel.radioChannel !== 'string'))).toEqual({
      3: 'A',
      4: 'B',
      6: 'C',
    });
  });

  it('refuses a single-channel move past capacity', () => {
    const channels = [namedChannel(0, 'A')];
    const result = moveProgrammedChannels(channels, [0], 8, 8);

    expect(result.refused).toBe('No free memory slot after 8. Clear a slot or choose another destination.');
    expect(result.channels).toBe(channels);
  });

  it('refuses when packed destinations would exceed capacity', () => {
    const channels = [namedChannel(0, 'A'), namedChannel(1, 'B')];
    const result = moveProgrammedChannels(channels, [0, 1], 7, 8);

    expect(result.refused).toBe('No free memory slot after 7. Clear a slot or choose another destination.');
    expect(result.channels).toBe(channels);
  });

  it('refuses when there are not enough empty slots above the target', () => {
    const channels = [namedChannel(0, 'A'), namedChannel(1, 'B'), namedChannel(2, 'C'), namedChannel(3, 'D')];
    const result = moveProgrammedChannels(channels, [0, 1], 2, 4);

    expect(result.refused).toBe('No free memory slot after 2. Clear a slot or choose another destination.');
    expect(result.previousToNext.size).toBe(0);
    expect(result.channels).toBe(channels);
  });
});

describe('createProgrammedChannel', () => {
  const populatedMap: RadioMemoryMap = {
    ...sampleMap,
    structs: [
      {
        id: 'channels',
        seek: 0,
        count: 128,
        stride: 16,
        fields: [
          { id: 'rxfreq', type: 'u32' },
          { id: 'txfreq', type: 'u32' },
          { id: 'rxtone', type: 'u16' },
          { id: 'txtone', type: 'u16' },
          { id: 'isuhf', type: 'bits', width: 1, value: { kind: 'boolean' } },
          {
            id: 'lowpower',
            type: 'bits',
            width: 2,
            value: { kind: 'integer', min: 0, max: 3 },
            ui: { group: 'channel', label: 'Power', widget: 'select' },
          },
          {
            id: 'wide',
            type: 'bits',
            width: 1,
            value: { kind: 'boolean' },
            ui: { group: 'channel', label: 'Mode', widget: 'switch' },
          },
          {
            id: 'scan',
            type: 'bits',
            width: 1,
            value: { kind: 'boolean' },
            ui: { group: 'channel', label: 'Scan', widget: 'switch' },
          },
          {
            id: 'bcl',
            type: 'bits',
            width: 1,
            value: { kind: 'boolean' },
            ui: { group: 'channel', label: 'BCL', widget: 'switch' },
          },
        ],
      },
      sampleMap.structs[1]!,
    ],
  };

  it('seeds radio extras and copies portable fields from a saved channel', () => {
    const created = createProgrammedChannel({
      channelNumber: 4,
      memoryMap: populatedMap,
      source: {
        name: 'CALLING',
        receiveFrequency: Frequency(146_940_000),
        transmitFrequency: Frequency(146_340_000),
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
        transmitTone: { tone: CTCSS.TONE_88_5, type: RadioToneType.CTCSS },
      },
    });

    expect(created.channelNumber).toBe(4);
    expect(created.radioChannel).not.toBeTypeOf('string');

    if (typeof created.radioChannel === 'string') {
      return;
    }

    expect(created.radioChannel.name).toBe('CALLING');
    expect(created.radioChannel.receiveFrequency).toBe(146_940_000);
    expect(created.radioChannel.transmitFrequency).toBe(146_340_000);
    expect(created.radioChannel.transmitTone).toEqual({ tone: CTCSS.TONE_88_5, type: RadioToneType.CTCSS });
    expect(created.settings).toMatchObject({
      lowpower: 0,
      transmitPower: 5,
      wide: true,
      mode: 'FM',
      scan: true,
      skip: '',
      bcl: false,
      isuhf: false,
    });
  });

  it('truncates names to the memory-map limit', () => {
    const created = createProgrammedChannel({
      channelNumber: 0,
      memoryMap: populatedMap,
      source: { name: 'VERYLONGNAME' },
    });

    expect(created.radioChannel).not.toBeTypeOf('string');

    if (typeof created.radioChannel === 'string') {
      return;
    }

    expect(created.radioChannel.name).toBe('VERYLON');
  });
});

describe('channelPatchFromLibrary', () => {
  it('copies name, frequencies, and tones', () => {
    expect(
      channelPatchFromLibrary({
        name: 'Local',
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_940_000),
        receiveTone: { tone: DCS.D023, type: RadioToneType.DCS },
        transmitTone: { tone: CTCSS.TONE_88_5, type: RadioToneType.CTCSS },
      }),
    ).toEqual({
      name: 'Local',
      receiveFrequencyHz: 146_520_000,
      transmitFrequencyHz: 146_940_000,
      receiveTone: { tone: DCS.D023, type: RadioToneType.DCS },
      transmitTone: { tone: CTCSS.TONE_88_5, type: RadioToneType.CTCSS },
    });
  });

  it('uses an empty name when the library channel has none', () => {
    expect(channelPatchFromLibrary({}).name).toBe('');
  });

  it('keeps the memory slot and radio settings when applied', () => {
    const next = applyChannelPatch(
      programmedChannel(),
      channelPatchFromLibrary({
        name: 'Library',
        receiveFrequency: Frequency(446_000_000),
        transmitFrequency: Frequency(441_000_000),
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
      }),
    );

    expect(next.channelNumber).toBe(3);
    expect(next.settings?.lowpower).toBe(0);
    expect(next.settings?.wide).toBe(true);
    expect(next.settings?.scan).toBe(true);
    expect(next.settings?.isuhf).toBe(true);

    if (typeof next.radioChannel === 'string') {
      return;
    }

    expect(next.radioChannel.name).toBe('Library');
    expect(next.radioChannel.receiveFrequency).toBe(446_000_000);
    expect(next.radioChannel.transmitFrequency).toBe(441_000_000);
  });
});

describe('assignLibraryChannelsToSlots', () => {
  it('fills unused slots in order and skips extras when the radio is full', () => {
    const tightMap: RadioMemoryMap = {
      ...sampleMap,
      structs: sampleMap.structs.map((struct) => (struct.id === 'channels' ? { ...struct, count: 2 } : struct)),
    };
    const assigned = assignLibraryChannelsToSlots(
      [
        { name: 'A', receiveFrequency: Frequency(146_520_000), transmitFrequency: Frequency(146_520_000) },
        { name: 'B', receiveFrequency: Frequency(146_940_000), transmitFrequency: Frequency(146_340_000) },
      ],
      [0],
      tightMap,
    );

    expect(assigned.programmed).toHaveLength(1);
    expect(assigned.skipped).toBe(1);
    expect(assigned.programmed[0]?.channelNumber).toBe(1);
    expect(assigned.programmed[0]?.radioChannel).not.toBeTypeOf('string');

    if (typeof assigned.programmed[0]?.radioChannel === 'object') {
      expect(assigned.programmed[0].radioChannel.name).toBe('A');
    }
  });
});

describe('describeLibrarySlotAssignment', () => {
  it('names the saved radio and the slots that will be filled', () => {
    expect(
      describeLibrarySlotAssignment({
        radioName: 'Mobile',
        sourceCount: 1,
        slotNumbers: [4, 5],
      }),
    ).toBe(
      'Add this channel to Mobile in unused memory slot 4? Write to the radio to apply the change on the device.',
    );
  });

  it('limits the copy when the radio cannot hold every channel', () => {
    expect(
      describeLibrarySlotAssignment({
        radioName: 'Base',
        sourceCount: 3,
        slotNumbers: [1, 2],
      }),
    ).toBe(
      'Only 2 unused slots remain on Base. Add the first 2 selected channels to memory slots 1 to 2? Write to the radio to apply the change on the device.',
    );
  });

  it('explains an empty selection when slots remain', () => {
    expect(
      describeLibrarySlotAssignment({
        radioName: 'Mobile',
        sourceCount: 0,
        slotNumbers: [0, 1],
      }),
    ).toBe('Mobile has 2 unused memory slots. Select channels to fill them.');
  });

  it('reports a radio with no unused slots', () => {
    expect(
      describeLibrarySlotAssignment({
        radioName: 'Mobile',
        sourceCount: 2,
        slotNumbers: [],
      }),
    ).toBe('There are no unused memory slots on Mobile.');
  });

  it('lists wrapped slot assignments without implying a backwards range', () => {
    expect(
      describeLibrarySlotAssignment({
        radioName: 'Mobile',
        sourceCount: 3,
        slotNumbers: [6, 7, 1, 2, 3, 4],
      }),
    ).toBe(
      'Add 3 channels to Mobile in unused memory slots 6 to 7 and 1? Write to the radio to apply the change on the device.',
    );
  });
});

describe('applyChannelPatch', () => {
  it('updates core RadioChannel fields and truncates the name', () => {
    const next = applyChannelPatch(
      programmedChannel(),
      {
        name: 'VERYLONGNAME',
        receiveFrequencyHz: 146_940_000,
        transmitFrequencyHz: 146_340_000,
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
        receiveTone: { tone: DCS.D023, type: RadioToneType.DCS },
      },
      { nameMaxLength: 7 },
    );

    expect(next.radioChannel).not.toBeTypeOf('string');
    if (typeof next.radioChannel === 'string') {
      return;
    }

    expect(next.radioChannel.name).toBe('VERYLON');
    expect(next.radioChannel.receiveFrequency).toBe(146_940_000);
    expect(next.radioChannel.transmitFrequency).toBe(146_340_000);
    expect(next.radioChannel.transmitTone).toEqual({ tone: 0, type: RadioToneType.CTCSS });
    expect(next.radioChannel.receiveTone).toEqual({ tone: 23, type: RadioToneType.DCS });
  });

  it('merges settings and keeps encode aliases in sync', () => {
    const next = applyChannelPatch(programmedChannel(), {
      settings: { lowpower: 1, wide: false, scan: false },
    });

    expect(next.settings).toMatchObject({
      lowpower: 1,
      transmitPower: 1,
      wide: false,
      mode: 'NFM',
      scan: false,
      skip: 'S',
    });
  });

  it('sets isuhf from the receive frequency when that field is present', () => {
    const vhf = applyChannelPatch(programmedChannel(), { receiveFrequencyHz: 146_520_000 });
    const uhf = applyChannelPatch(programmedChannel(), { receiveFrequencyHz: 446_000_000 });

    expect(vhf.settings?.isuhf).toBe(false);
    expect(uhf.settings?.isuhf).toBe(true);
  });

  it('keeps duplex in sync with transmit and receive frequencies', () => {
    const plus = applyChannelPatch(programmedChannel({ settings: { duplex: '' } }), {
      transmitFrequencyHz: 147_120_000,
    });
    const off = applyChannelPatch(plus, { transmitFrequencyHz: 146_520_000 });

    expect(plus.settings?.duplex).toBe('+');
    expect(off.settings?.duplex).toBe('');
  });
});

describe('channel extras', () => {
  const power: RadioMemoryMapUiField = {
    path: 'lowpower',
    structId: 'channels',
    fieldId: 'lowpower',
    ui: { group: 'channel', label: 'Power', widget: 'select' },
    value: { kind: 'integer', min: 0, max: 3 },
  };
  const mode: RadioMemoryMapUiField = {
    path: 'wide',
    structId: 'channels',
    fieldId: 'wide',
    ui: { group: 'channel', label: 'Mode', widget: 'switch' },
    value: { kind: 'boolean' },
  };
  const scode: RadioMemoryMapUiField = {
    path: 'scode',
    structId: 'channels',
    fieldId: 'scode',
    ui: { group: 'channel', label: 'PTT ID', widget: 'integer' },
    value: { kind: 'integer', min: 0, max: 15 },
  };
  const pttid: RadioMemoryMapUiField = {
    path: 'pttid',
    structId: 'channels',
    fieldId: 'pttid',
    ui: { group: 'channel', label: 'PTT-ID', widget: 'select' },
    value: { kind: 'enum', values: ['Off', 'BOT', 'EOT', 'Both'] },
  };
  const duplex: RadioMemoryMapUiField = {
    path: 'duplex',
    structId: 'channels',
    fieldId: 'duplex',
    ui: { group: 'channel', label: 'Duplex', widget: 'select' },
    value: { kind: 'enum', values: ['', '+', '-', '', 'split'] },
  };

  it('builds High/Low options for power and Wide/Narrow for mode', () => {
    const powerEditor = channelFieldEditor(power);
    const modeEditor = channelFieldEditor(mode);

    expect(powerEditor.kind).toBe('select');
    if (powerEditor.kind === 'select') {
      expect(powerEditor.items.map((item) => item.label)).toEqual(['High', 'Low']);
    }

    expect(modeEditor.kind).toBe('select');
    if (modeEditor.kind === 'select') {
      expect(modeEditor.items.map((item) => item.label)).toEqual(['Wide', 'Narrow']);
    }
  });

  it('serializes and parses power, mode, and 1-based PTT ID', () => {
    expect(serializeChannelFieldValue(power, 0)).toBe('0');
    expect(parseChannelFieldValue(power, '1')).toBe(1);
    expect(serializeChannelFieldValue(mode, false)).toBe('false');
    expect(parseChannelFieldValue(mode, 'true')).toBe(true);
    expect(serializeChannelFieldValue(scode, 0)).toBe('1');
    expect(parseChannelFieldValue(scode, '16')).toBe(15);
    expect(parseChannelFieldValue(pttid, 'BOT')).toBe('BOT');
  });

  it('maps Kenwood duplex empty string to Off instead of a blank select value', () => {
    const editor = channelFieldEditor(duplex);

    expect(editor.kind).toBe('select');
    if (editor.kind !== 'select') {
      return;
    }

    expect(editor.items).toEqual([
      { label: 'Off', value: 'off' },
      { label: '+', value: '+' },
      { label: '-', value: '-' },
      { label: 'Split', value: 'split' },
    ]);
    expect(serializeChannelFieldValue(duplex, undefined)).toBe('off');
    expect(serializeChannelFieldValue(duplex, '')).toBe('off');
    expect(serializeChannelFieldValue(duplex, '+')).toBe('+');
    expect(parseChannelFieldValue(duplex, 'off')).toBe('');
    expect(parseChannelFieldValue(duplex, '+')).toBe('+');
  });

  it('shifts transmit frequency when duplex changes', () => {
    expect(patchFromDuplex(146_520_000, 146_520_000, 'off')).toEqual({
      transmitFrequencyHz: 146_520_000,
      settings: { duplex: '', split: false },
    });
    expect(patchFromDuplex(146_520_000, 146_520_000, '+')).toEqual({
      transmitFrequencyHz: 147_120_000,
      settings: { duplex: '+', split: false },
    });
    expect(patchFromDuplex(146_940_000, 146_340_000, 'off')).toEqual({
      transmitFrequencyHz: 146_940_000,
      settings: { duplex: '', split: false },
    });
    expect(patchFromDuplex(146_520_000, 146_520_000, 'split')).toEqual({
      settings: { duplex: 'split', split: true },
    });
  });
});

describe('defaultRepeaterOffsetHz', () => {
  it('uses 100 kHz on 10 m FM, including the edges', () => {
    expect(defaultRepeaterOffsetHz(29_500_000)).toBe(100_000);
    expect(defaultRepeaterOffsetHz(29_600_000)).toBe(100_000);
    expect(defaultRepeaterOffsetHz(29_700_000)).toBe(100_000);
    expect(defaultRepeaterOffsetHz(29_499_999)).toBe(600_000);
    expect(defaultRepeaterOffsetHz(29_700_001)).toBe(600_000);
  });

  it('uses 500 kHz on 6 m, including the edges', () => {
    expect(defaultRepeaterOffsetHz(50_000_000)).toBe(500_000);
    expect(defaultRepeaterOffsetHz(52_000_000)).toBe(500_000);
    expect(defaultRepeaterOffsetHz(54_000_000)).toBe(500_000);
    expect(defaultRepeaterOffsetHz(49_999_999)).toBe(600_000);
    expect(defaultRepeaterOffsetHz(54_000_001)).toBe(600_000);
  });

  it('uses 600 kHz on 2 m, including the edges', () => {
    expect(defaultRepeaterOffsetHz(144_000_000)).toBe(600_000);
    expect(defaultRepeaterOffsetHz(146_520_000)).toBe(600_000);
    expect(defaultRepeaterOffsetHz(148_000_000)).toBe(600_000);
    expect(defaultRepeaterOffsetHz(143_999_999)).toBe(600_000);
    expect(defaultRepeaterOffsetHz(148_000_001)).toBe(600_000);
  });

  it('uses 1.6 MHz on 1.25 m, including the edges', () => {
    expect(defaultRepeaterOffsetHz(222_000_000)).toBe(1_600_000);
    expect(defaultRepeaterOffsetHz(223_500_000)).toBe(1_600_000);
    expect(defaultRepeaterOffsetHz(225_000_000)).toBe(1_600_000);
    expect(defaultRepeaterOffsetHz(221_999_999)).toBe(600_000);
    expect(defaultRepeaterOffsetHz(225_000_001)).toBe(600_000);
  });

  it('uses 5 MHz on 70 cm, including the edges', () => {
    expect(defaultRepeaterOffsetHz(420_000_000)).toBe(5_000_000);
    expect(defaultRepeaterOffsetHz(446_000_000)).toBe(5_000_000);
    expect(defaultRepeaterOffsetHz(450_000_000)).toBe(5_000_000);
    expect(defaultRepeaterOffsetHz(419_999_999)).toBe(5_000_000);
    expect(defaultRepeaterOffsetHz(450_000_001)).toBe(5_000_000);
  });

  it('uses 25 MHz on 33 cm, including the edges', () => {
    expect(defaultRepeaterOffsetHz(902_000_000)).toBe(25_000_000);
    expect(defaultRepeaterOffsetHz(927_500_000)).toBe(25_000_000);
    expect(defaultRepeaterOffsetHz(928_000_000)).toBe(25_000_000);
    expect(defaultRepeaterOffsetHz(901_999_999)).toBe(5_000_000);
    expect(defaultRepeaterOffsetHz(928_000_001)).toBe(5_000_000);
  });

  it('uses 12 MHz on 23 cm, including the edges', () => {
    expect(defaultRepeaterOffsetHz(1_240_000_000)).toBe(12_000_000);
    expect(defaultRepeaterOffsetHz(1_270_000_000)).toBe(12_000_000);
    expect(defaultRepeaterOffsetHz(1_300_000_000)).toBe(12_000_000);
    expect(defaultRepeaterOffsetHz(1_239_999_999)).toBe(5_000_000);
    expect(defaultRepeaterOffsetHz(1_300_000_001)).toBe(5_000_000);
  });

  it('applies the 1.25 m split when duplex is selected with no existing offset', () => {
    expect(patchFromDuplex(224_000_000, 224_000_000, '-')).toEqual({
      transmitFrequencyHz: 222_400_000,
      settings: { duplex: '-', split: false },
    });
  });
});

describe('channel edit codec round-trip', () => {
  function uv5rCodec() {
    const rootDirectory = join(dirname(fileURLToPath(import.meta.url)), '../..');
    const memoryMap = JSON.parse(
      readFileSync(
        join(rootDirectory, 'node_modules/@springfield/radio-module-baofeng/src/shared/memory-maps/uv5r-settings.json'),
        'utf8',
      ),
    ) as RadioMemoryMap;
    const memoryConfig: RadioMemoryConfig = {
      chunkSize: 64,
      addressSize: 2,
      addressEndianness: 'big',
      segments: {
        channels: { startAddress: 0, endAddress: 6143 },
        settings: { startAddress: 7872, endAddress: 8191 },
      },
    };
    const modelId = 'baofeng-uv5r' as RadioModelId;
    const codec = createMemoryMapCodec({
      radioModel: modelId,
      memoryMap,
      memoryConfig,
      logger: new MockLogLayer(),
    });

    return { codec, memoryMap, modelId };
  }

  it('persists a patched name and frequencies through the memory-map codec', async () => {
    const { codec, modelId } = uv5rCodec();
    const originalProgram: RadioProgram = {
      channels: [programmedChannel({ channelNumber: 0 })],
      settings: {},
    };

    const encoded = codec.encode(originalProgram, { contents: new Uint8Array(8192).fill(0xff), radioModel: modelId });
    const decoded = codec.decode(encoded);
    const patched = applyChannelPatch(
      decoded.channels[0]!,
      {
        name: 'CALL',
        receiveFrequencyHz: 146_940_000,
        transmitFrequencyHz: 146_340_000,
        settings: { lowpower: 1 },
      },
      { nameMaxLength: 7 },
    );

    const encodedAgain = codec.encode({ ...decoded, channels: [patched] }, encoded);
    const again = codec.decode(encodedAgain);
    const channel = again.channels[0];

    expect(channel).not.toBe(undefined);
    expect(typeof channel?.radioChannel).toBe('object');

    if (!channel || typeof channel.radioChannel === 'string') {
      return;
    }

    expect(channel.radioChannel.name).toBe('CALL');
    expect(channel.radioChannel.receiveFrequency).toBe(146_940_000);
    expect(channel.radioChannel.transmitFrequency).toBe(146_340_000);
    expect(channel.settings?.lowpower).toBe(1);
  });

  it('adds a new memory slot and omits it after removal', () => {
    const { codec, memoryMap, modelId } = uv5rCodec();
    const empty: RadioProgram = { channels: [], settings: {} };
    const created = createProgrammedChannel({
      channelNumber: 5,
      memoryMap,
      source: {
        name: 'SIMPLEX',
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_520_000),
      },
    });

    const encoded = codec.encode(
      { ...empty, channels: [created] },
      { contents: new Uint8Array(8192).fill(0xff), radioModel: modelId },
    );
    const decoded = codec.decode(encoded);

    expect(decoded.channels.map((channel) => channel.channelNumber)).toEqual([5]);
    expect(decoded.channels[0]?.radioChannel).not.toBeTypeOf('string');

    if (typeof decoded.channels[0]?.radioChannel === 'object') {
      expect(decoded.channels[0].radioChannel.name).toBe('SIMPLEX');
      expect(decoded.channels[0].radioChannel.receiveFrequency).toBe(146_520_000);
    }

    const cleared = codec.encode({ ...decoded, channels: [] }, encoded);
    const afterRemove = codec.decode(cleared);

    expect(afterRemove.channels).toEqual([]);
  });

  it('writes an empty slot marker when memory slot 6 is removed', () => {
    const { codec, memoryMap, modelId } = uv5rCodec();
    const channelsStruct = memoryMap.structs.find((struct) => struct.id === memoryMap.channelBindings?.records);

    expect(channelsStruct).toBeDefined();

    const created = createProgrammedChannel({
      channelNumber: 6,
      memoryMap,
      source: {
        name: 'WX1',
        receiveFrequency: Frequency(162_550_000),
        transmitFrequency: Frequency(162_550_000),
      },
    });

    const encoded = codec.encode(
      { channels: [created], settings: {} },
      { contents: new Uint8Array(8192).fill(0xff), radioModel: modelId },
    );
    const decoded = codec.decode(encoded);

    expect(decoded.channels.map((channel) => channel.channelNumber)).toEqual([6]);

    const cleared = codec.encode({ ...decoded, channels: [] }, encoded);
    const afterRemove = codec.decode(cleared);

    expect(afterRemove.channels).toEqual([]);

    const radioAddress = structInstanceAddress(channelsStruct!, 6);
    const bufferOffset = radioAddress;
    expect(cleared.contents[bufferOffset]).toBe(0xff);
  });
});
