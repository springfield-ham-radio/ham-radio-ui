import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CTCSS, Frequency, type RadioMemoryMap, type RadioProgram, type RadioProgrammedChannel, RadioToneType } from '@springfield/ham-radio-api';
import { diffRadioPrograms, summarizeWriteReview, writeReviewCapabilityFindings } from '../../app/utils/radio-write-review.ts';
import { kenwoodSchema, thF6NameMap } from './channel-validation.test.ts';

const memoryMap: RadioMemoryMap = {
  version: '1.0.0',
  groups: [
    { id: 'basic', label: 'Basic Settings' },
    { id: 'audio', label: 'Audio' },
  ],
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
      fields: [
        {
          id: 'lowpower',
          type: 'u8',
          value: { kind: 'integer', min: 0, max: 1 },
          ui: { group: 'channel', label: 'Power', widget: 'select' },
        },
        {
          id: 'wide',
          type: 'u8',
          value: { kind: 'boolean' },
          ui: { group: 'channel', label: 'Mode', widget: 'switch' },
        },
        {
          id: 'scan',
          type: 'u8',
          value: { kind: 'boolean' },
          ui: { group: 'channel', label: 'Scan', widget: 'switch' },
        },
        {
          id: 'duplex',
          type: 'u8',
          value: { kind: 'enum', values: ['', '+', '-', 'split'] },
          ui: { group: 'channel', label: 'Duplex', widget: 'select' },
        },
      ],
    },
    {
      id: 'names',
      seek: '0x1000',
      count: 128,
      stride: 16,
      fields: [{ id: 'name', type: 'u8', value: { kind: 'ascii', length: 7 } }],
    },
    {
      id: 'settings',
      seek: '0x1EC0',
      fields: [
        {
          id: 'squelch',
          type: 'u8',
          value: { kind: 'integer', min: 0, max: 9 },
          ui: { group: 'basic', label: 'Squelch', widget: 'integer' },
        },
        {
          id: 'beep',
          type: 'u8',
          value: { kind: 'boolean' },
          ui: { group: 'basic', label: 'Beep', widget: 'switch' },
        },
        {
          id: 'vox',
          type: 'u8',
          value: { kind: 'integer', min: 0, max: 10 },
          ui: { group: 'audio', label: 'VOX', widget: 'integer' },
        },
      ],
    },
  ],
};

function channel(overrides: Partial<RadioProgrammedChannel> & { channelNumber: number }): RadioProgrammedChannel {
  const radioChannel = overrides.radioChannel;

  return {
    channelNumber: overrides.channelNumber,
    settings: overrides.settings,
    radioChannel:
      typeof radioChannel === 'string'
        ? radioChannel
        : {
            name: 'SIMPLEX',
            receiveFrequency: Frequency(146_520_000),
            transmitFrequency: Frequency(146_520_000),
            receiveTone: { tone: 0, type: RadioToneType.CTCSS },
            transmitTone: { tone: 0, type: RadioToneType.CTCSS },
            ...radioChannel,
          },
  };
}

function program(channels: RadioProgrammedChannel[], settings: RadioProgram['settings'] = {}): RadioProgram {
  return { channels, settings };
}

describe('diffRadioPrograms', () => {
  it('should list added, cleared, and changed channels with field before and after values', () => {
    const before = program([
      channel({ channelNumber: 1, radioChannel: { name: 'CALL' } }),
      channel({
        channelNumber: 2,
        radioChannel: {
          name: 'OLD',
          receiveFrequency: Frequency(147_000_000),
          transmitFrequency: Frequency(147_600_000),
        },
        settings: { lowpower: 0, wide: true, scan: true, duplex: '+' },
      }),
      channel({
        channelNumber: 4,
        radioChannel: {
          name: 'RPT',
          receiveFrequency: Frequency(146_940_000),
          transmitFrequency: Frequency(146_340_000),
          transmitTone: { tone: CTCSS.TONE_100_0, type: RadioToneType.CTCSS },
        },
        settings: { lowpower: 0, wide: true, scan: true, duplex: '-' },
      }),
    ]);
    const after = program([
      channel({ channelNumber: 1, radioChannel: { name: 'CALL' } }),
      channel({
        channelNumber: 3,
        radioChannel: { name: 'NEW' },
        settings: { lowpower: 1, wide: false, scan: false },
      }),
      channel({
        channelNumber: 4,
        radioChannel: {
          name: 'REPEATER',
          receiveFrequency: Frequency(146_940_000),
          transmitFrequency: Frequency(146_340_000),
          transmitTone: { tone: CTCSS.TONE_88_5, type: RadioToneType.CTCSS },
        },
        settings: { lowpower: 1, wide: false, scan: false, duplex: '-' },
      }),
    ]);

    const diff = diffRadioPrograms(before, after, memoryMap);

    expect(diff.channels.map((entry) => [entry.channelNumber, entry.kind, entry.name])).toEqual([
      [2, 'cleared', 'OLD'],
      [3, 'added', 'NEW'],
      [4, 'changed', 'REPEATER'],
    ]);
    expect(diff.channels[0]?.fields).toEqual([
      { id: 'name', label: 'Name', before: 'OLD', after: '—' },
      { id: 'frequency', label: 'Frequency', before: '147.0000 MHz', after: '—' },
      { id: 'offset', label: 'Offset', before: '+ 0.6000 MHz', after: '—' },
      { id: 'channel.lowpower', label: 'Power', before: 'High', after: '—' },
      { id: 'channel.wide', label: 'Mode', before: 'Wide', after: '—' },
      { id: 'channel.scan', label: 'Scan', before: 'On', after: '—' },
    ]);
    expect(diff.channels[1]?.fields.map((field) => field.label)).toEqual([
      'Name',
      'Frequency',
      'Power',
      'Mode',
      'Scan',
    ]);
    expect(diff.channels[1]?.fields.find((field) => field.id === 'offset')).toBeUndefined();
    expect(diff.channels[2]?.fields).toEqual([
      { id: 'name', label: 'Name', before: 'RPT', after: 'REPEATER' },
      { id: 'transmitTone', label: 'Transmit tone', before: 'CTCSS 100.0', after: 'CTCSS 88.5' },
      { id: 'channel.lowpower', label: 'Power', before: 'High', after: 'Low' },
      { id: 'channel.wide', label: 'Mode', before: 'Wide', after: 'Narrow' },
      { id: 'channel.scan', label: 'Scan', before: 'On', after: 'Off' },
    ]);
  });

  it('should treat a raw string slot as empty and omit channels that did not change', () => {
    const before = program([
      channel({ channelNumber: 1, radioChannel: { name: 'KEEP' } }),
      channel({ channelNumber: 8, radioChannel: 'raw' }),
    ]);
    const after = program([
      channel({ channelNumber: 1, radioChannel: { name: 'KEEP' } }),
      channel({ channelNumber: 8, radioChannel: { name: 'FILLED' } }),
    ]);

    const diff = diffRadioPrograms(before, after, memoryMap);

    expect(diff.channels).toHaveLength(1);
    expect(diff.channels[0]).toMatchObject({ channelNumber: 8, kind: 'added', name: 'FILLED' });
  });

  it('should describe a split offset and a DCS tone', () => {
    const before = program([channel({ channelNumber: 5 })]);
    const after = program([
      channel({
        channelNumber: 5,
        radioChannel: {
          name: 'SPLIT',
          receiveFrequency: Frequency(146_520_000),
          transmitFrequency: Frequency(145_110_000),
          receiveTone: { tone: 23, type: RadioToneType.DCS },
        },
        settings: { duplex: 'split', split: true },
      }),
    ]);

    const diff = diffRadioPrograms(before, after, memoryMap);
    const fields = diff.channels[0]?.fields ?? [];

    expect(fields.find((field) => field.id === 'offset')).toEqual({
      id: 'offset',
      label: 'Offset',
      before: 'Off',
      after: 'Split 145.1100 MHz',
    });
    expect(fields.find((field) => field.id === 'receiveTone')).toEqual({
      id: 'receiveTone',
      label: 'Receive tone',
      before: 'None',
      after: 'DCS 023',
    });
    expect(fields.some((field) => field.id === 'channel.duplex')).toBe(false);
  });

  it('should show empty FM frequency in write review when a slot is cleared', () => {
    const scaledMap: RadioMemoryMap = {
      version: '1.0.0',
      groups: [{ id: 'fm', label: 'FM' }],
      structs: [
        {
          id: 'fmRadioList',
          seek: 0,
          count: 2,
          stride: 24,
          fields: [
            {
              id: 'freq',
              type: 'u32',
              value: { kind: 'integer', min: 76_000_000, max: 108_000_000 },
              ui: {
                group: 'fm',
                label: 'Frequency',
                widget: 'integer',
                scale: 1_000_000,
                unit: 'MHz',
                step: 0.1,
              },
            },
            {
              id: 'name',
              type: 'u8',
              value: { kind: 'ascii', length: 16, pad: 0 },
              ui: { group: 'fm', label: 'Name', widget: 'text' },
            },
          ],
        },
      ],
    };

    const before = program([], {
      fmRadioList: [{ freq: 88_100_000, name: 'TEST0' }, null],
    });
    const after = program([], {
      fmRadioList: [{ freq: 0xffff_ffff, used: 0xff, name: '' }, null],
    });

    const diff = diffRadioPrograms(before, after, scaledMap);
    const freq = diff.settingsGroups
      .flatMap((group) => group.fields)
      .find((field) => field.id === 'fmRadioList.0.freq');
    const name = diff.settingsGroups
      .flatMap((group) => group.fields)
      .find((field) => field.id === 'fmRadioList.0.name');

    expect(freq).toMatchObject({ before: '88.1 MHz', after: '—' });
    expect(name).toMatchObject({ before: 'TEST0', after: '—' });
  });

  it('should omit write review rows when a blank slot becomes the sentinel', () => {
    const scaledMap: RadioMemoryMap = {
      version: '1.0.0',
      groups: [{ id: 'fm', label: 'FM' }],
      structs: [
        {
          id: 'fmRadioList',
          seek: 0,
          count: 2,
          stride: 24,
          fields: [
            {
              id: 'freq',
              type: 'u32',
              value: { kind: 'integer', min: 76_000_000, max: 108_000_000 },
              ui: {
                group: 'fm',
                label: 'Frequency',
                widget: 'integer',
                scale: 1_000_000,
                unit: 'MHz',
                step: 0.1,
              },
            },
          ],
        },
      ],
    };

    const before = program([], { fmRadioList: [null, null] });
    const after = program([], {
      fmRadioList: [{ freq: 0xffff_ffff, used: 0xff, name: '' }, null],
    });

    const diff = diffRadioPrograms(before, after, scaledMap);
    const freqRows = diff.settingsGroups.flatMap((group) => group.fields).filter((field) => field.id.includes('.freq'));

    expect(freqRows).toEqual([]);
  });

  it('should show scaled integer settings in display units', () => {
    const scaledMap: RadioMemoryMap = {
      version: '1.0.0',
      groups: [{ id: 'fm', label: 'FM' }],
      structs: [
        {
          id: 'fmRadioList',
          seek: 0,
          count: 2,
          stride: 24,
          fields: [
            {
              id: 'freq',
              type: 'u32',
              value: { kind: 'integer', min: 76_000_000, max: 108_000_000 },
              ui: {
                group: 'fm',
                label: 'Frequency',
                widget: 'integer',
                scale: 1_000_000,
                unit: 'MHz',
                step: 0.1,
              },
            },
          ],
        },
      ],
    };

    const before = program([], { fmRadioList: [{ freq: 88_100_000 }, { freq: 88_100_000 }] });
    const after = program([], { fmRadioList: [{ freq: 88_100_000 }, { freq: 101_100_000 }] });

    const diff = diffRadioPrograms(before, after, scaledMap);

    expect(diff.settingsGroups).toEqual([
      {
        id: 'fm',
        label: 'FM',
        fields: [
          {
            id: 'fmRadioList.1.freq',
            label: 'Frequency 2',
            before: '88.1 MHz',
            after: '101.1 MHz',
          },
        ],
      },
    ]);
  });

  it('should group changed settings and skip groups that match', () => {
    const before = program([], { settings: { squelch: 3, beep: false, vox: 1 } });
    const after = program([], { settings: { squelch: 5, beep: true, vox: 1 } });

    const diff = diffRadioPrograms(before, after, memoryMap);

    expect(diff.channels).toEqual([]);
    expect(diff.settingsGroups).toEqual([
      {
        id: 'basic',
        label: 'Basic Settings',
        fields: [
          { id: 'settings.squelch', label: 'Squelch', before: '3', after: '5' },
          { id: 'settings.beep', label: 'Beep', before: 'Off', after: 'On' },
        ],
      },
    ]);
    expect(summarizeWriteReview(diff)).toBe('2 settings changed.');
  });

  it('should prefix a section subgroup on a changed setting and leave legacy subgroup labels alone', () => {
    const sectioned = {
      version: '1.0.0',
      groups: [
        {
          id: 'aprs',
          label: 'APRS',
          groups: [{ id: 'beacon-tx', label: 'Beacon TX Control' }],
        },
        {
          id: 'basic',
          label: 'Basic Settings',
          groups: [{ id: 'receive', label: 'Receive' }],
        },
      ],
      structs: [
        {
          id: 'settings',
          seek: 0,
          fields: [
            {
              id: 'method',
              type: 'u8',
              value: { kind: 'enum', values: ['Manual', 'PTT'] },
              ui: {
                group: 'aprs',
                subgroup: 'beacon-tx',
                label: 'Method',
                widget: 'select',
                section: 'APRS',
                sectionOrder: 5,
                menu: { number: 510, code: 'Method' },
              },
            },
            {
              id: 'groupName',
              type: 'u8',
              value: { kind: 'ascii', length: 8 },
              ui: {
                group: 'memory',
                label: 'Group name',
                widget: 'text',
                section: 'Memory',
                sectionOrder: 2,
              },
            },
            {
              id: 'squelch',
              type: 'u8',
              value: { kind: 'integer', min: 0, max: 9 },
              ui: { group: 'basic', subgroup: 'receive', label: 'Squelch', widget: 'integer' },
            },
          ],
        },
      ],
    } as RadioMemoryMap;

    const before = program([], { settings: { method: 'Manual', groupName: 'A', squelch: 1 } });
    const after = program([], { settings: { method: 'PTT', groupName: 'B', squelch: 4 } });
    const diff = diffRadioPrograms(before, after, sectioned);

    expect(diff.settingsGroups).toEqual([
      {
        id: 'memory',
        label: 'Memory',
        fields: [{ id: 'settings.groupName', label: 'Group name', before: 'A', after: 'B' }],
      },
      {
        id: 'aprs',
        label: 'APRS',
        fields: [{ id: 'settings.method', label: 'Beacon TX Control · Method', before: 'Manual', after: 'PTT' }],
      },
      {
        id: 'other',
        label: 'Other',
        fields: [{ id: 'settings.squelch', label: 'Squelch', before: '1', after: '4' }],
      },
    ]);

    const legacy = {
      version: '1.0.0',
      groups: [{ id: 'basic', label: 'Basic Settings', groups: [{ id: 'receive', label: 'Receive' }] }],
      structs: [
        {
          id: 'settings',
          seek: 0,
          fields: [
            {
              id: 'squelch',
              type: 'u8',
              value: { kind: 'integer', min: 0, max: 9 },
              ui: { group: 'basic', subgroup: 'receive', label: 'Squelch', widget: 'integer' },
            },
          ],
        },
      ],
    } as RadioMemoryMap;
    const legacyDiff = diffRadioPrograms(
      program([], { settings: { squelch: 1 } }),
      program([], { settings: { squelch: 4 } }),
      legacy,
    );

    expect(legacyDiff.settingsGroups).toEqual([
      {
        id: 'basic',
        label: 'Basic Settings',
        fields: [{ id: 'settings.squelch', label: 'Squelch', before: '1', after: '4' }],
      },
    ]);
  });

  it('should summarize mixed channel and setting changes', () => {
    const before = program([channel({ channelNumber: 1 })]);
    const after = program([], { settings: { squelch: 1 } });

    const diff = diffRadioPrograms(before, after, memoryMap);

    expect(summarizeWriteReview(diff)).toBe('1 channel cleared. 1 setting changed.');
  });

  it('should summarize capability findings for the image about to be written', () => {
    const radio = {
      bands: ['2m', '70cm'],
      memoryMap,
      channelSchema: { properties: { name: { maxLength: 7 } } },
    };
    const clean = writeReviewCapabilityFindings(program([channel({ channelNumber: 1 })]), radio);

    expect(clean.allFit).toBe(true);
    expect(clean.hasErrors).toBe(false);

    const mixed = writeReviewCapabilityFindings(
      program([
        channel({
          channelNumber: 0,
          radioChannel: {
            name: 'ABCDEFGH',
            receiveFrequency: Frequency(146_520_000),
            transmitFrequency: Frequency(146_520_000),
            receiveTone: { tone: 0, type: RadioToneType.CTCSS },
            transmitTone: { tone: 0, type: RadioToneType.CTCSS },
          },
        }),
        channel({
          channelNumber: 1,
          radioChannel: {
            name: '1.25 m',
            receiveFrequency: Frequency(223_500_000),
            transmitFrequency: Frequency(223_500_000),
            receiveTone: { tone: 0, type: RadioToneType.CTCSS },
            transmitTone: { tone: 0, type: RadioToneType.CTCSS },
          },
        }),
      ]),
      radio,
    );

    expect(mixed.allFit).toBe(false);
    expect(mixed.hasErrors).toBe(true);
    expect(mixed.rows).toHaveLength(2);
    expect(mixed.rows[1]?.findings.some((finding) => finding.code === 'transmit-outside-bands')).toBe(true);
  });

  it('accepts a TM-D710A write image with weather channels and renamed channels 1 and 3', () => {
    const tmD710Radio = {
      bands: ['2m', '1.25m', '70cm', '23cm'],
      memoryMap: thF6NameMap,
      channelSchema: kenwoodSchema,
    };
    const summary = writeReviewCapabilityFindings(
      program([
        channel({
          channelNumber: 0,
          radioChannel: {
            name: 'WX REG',
            receiveFrequency: Frequency(162_400_000),
            transmitFrequency: Frequency(162_400_000),
          },
        }),
        channel({ channelNumber: 1, radioChannel: { name: 'Renamed1' } }),
        channel({ channelNumber: 3, radioChannel: { name: 'Renamed3' } }),
        channel({
          channelNumber: 8,
          radioChannel: {
            name: 'WX 1',
            receiveFrequency: Frequency(162_550_000),
            transmitFrequency: Frequency(162_550_000),
          },
        }),
        channel({
          channelNumber: 9,
          radioChannel: {
            name: 'WX 8',
            receiveFrequency: Frequency(161_650_000),
            transmitFrequency: Frequency(161_650_000),
          },
        }),
        channel({
          channelNumber: 10,
          radioChannel: {
            name: 'WX 10',
            receiveFrequency: Frequency(163_275_000),
            transmitFrequency: Frequency(163_275_000),
          },
        }),
      ]),
      tmD710Radio,
    );

    expect(summary.rows).toEqual([]);
    expect(summary.allFit).toBe(true);
    expect(summary.hasErrors).toBe(false);

    const review = readFileSync(join(process.cwd(), 'app/components/RadioWriteReview.vue'), 'utf8');
    expect(review).toContain('v-if="capability.hasErrors"');
    expect(review).toContain('Write this image even though some channels have validation errors');
  });

  it('should run band checks without a memory map and say those checks are limited', () => {
    const summary = writeReviewCapabilityFindings(program([channel({ channelNumber: 1 })]), {
      bands: ['2m', '70cm'],
    });

    expect(summary.limitedChecks).toBe(true);
    expect(summary.allFit).toBe(true);
    expect(summary.hasErrors).toBe(false);
  });

  it('should report no changes when the programs match', () => {
    const image = program([channel({ channelNumber: 1, radioChannel: { name: 'KEEP' } })], {
      settings: { squelch: 2 },
    });

    const diff = diffRadioPrograms(image, image, memoryMap);

    expect(diff.channels).toEqual([]);
    expect(diff.settingsGroups).toEqual([]);
    expect(summarizeWriteReview(diff)).toBe('No channel or setting changes.');
  });

  it('should label a record field and collapse a coordinate into one review line', () => {
    const objectRecord = { id: 'aprs-object', index: 1, label: 'Object 1' };
    const latitude = (part: 'degrees' | 'minutes' | 'fraction', id: string) => ({
      id,
      type: 'u8' as const,
      value: { kind: 'integer' as const, min: 0, max: 10000 },
      ui: {
        group: 'aprs',
        subgroup: 'beacon-tx',
        label: `Latitude ${part}`,
        widget: 'integer' as const,
        section: 'APRS',
        sectionOrder: 5,
        menu: { number: 516, code: 'Object' },
        record: objectRecord,
        composite: { id: 'obj1-lat', kind: 'coordinate', axis: 'lat', part, fractionScale: 10000, label: 'Latitude' },
      },
    });
    const map = {
      version: '1.0.0',
      groups: [{ id: 'aprs', label: 'APRS', groups: [{ id: 'beacon-tx', label: 'Beacon TX Control' }] }],
      structs: [
        {
          id: 'aprsObject',
          seek: 0,
          fields: [
            {
              id: 'name',
              type: 'u8',
              value: { kind: 'ascii', length: 9 },
              ui: {
                group: 'aprs',
                subgroup: 'beacon-tx',
                label: 'Name 1',
                widget: 'text',
                section: 'APRS',
                sectionOrder: 5,
                menu: { number: 516, code: 'Object' },
                record: objectRecord,
              },
            },
            latitude('degrees', 'latDegrees'),
            latitude('minutes', 'latMinutes'),
            latitude('fraction', 'latFraction'),
          ],
        },
      ],
    } as RadioMemoryMap;

    const before = program([], { aprsObject: { name: 'EYE', latDegrees: 30, latMinutes: 12, latFraction: 3400 } });
    const after = program([], { aprsObject: { name: 'SAT', latDegrees: 0, latMinutes: 0, latFraction: 0 } });
    const diff = diffRadioPrograms(before, after, map);
    const fields = diff.settingsGroups[0]?.fields ?? [];

    expect(fields.map((field) => field.label)).toEqual([
      'Beacon TX Control · Object 1 · Name',
      'Beacon TX Control · Object 1 · Latitude',
    ]);
    expect(fields[1]).toMatchObject({
      id: 'composite:obj1-lat',
      before: "30° 12.34'",
      after: "00° 00.00'",
    });
    expect(fields.some((field) => field.id.includes('latDegrees'))).toBe(false);
  });
});
