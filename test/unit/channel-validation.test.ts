import { describe, expect, it } from 'vitest';
import { CTCSS, Frequency, type RadioMemoryMap, type RadioTone, RadioToneType } from '@springfield/ham-radio-api';
import {
  addToRadioRowsWithoutErrors,
  addToRadioValidationRows,
  channelFitBadgeState,
  channelFitsRadio,
  partitionChannelFindings,
  validateChannelForRadio,
  type ChannelValidationRadio,
} from '../../app/utils/channel-validation.ts';

const uv5rMemoryMap: RadioMemoryMap = {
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
      fields: [
        { id: 'rxfreq', type: 'u8', value: { kind: 'lbcd', length: 4, scale: 10 } },
        { id: 'txfreq', type: 'u8', value: { kind: 'lbcd', length: 4, scale: 10 } },
        {
          id: 'rxtone',
          type: 'u16',
          value: {
            kind: 'tone',
            ctcssMin: 600,
            reverseOffset: 105,
            values: [23, 25, 754],
          },
        },
        {
          id: 'txtone',
          type: 'u16',
          value: {
            kind: 'tone',
            ctcssMin: 600,
            reverseOffset: 105,
            values: [23, 25, 754],
          },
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
  ],
};

const uv5rSchema = {
  properties: {
    name: { maxLength: 7 },
    receiveFrequency: { minimum: 136_000_000, maximum: 174_000_000 },
    transmitFrequency: { minimum: 136_000_000, maximum: 174_000_000 },
  },
};

export const kenwoodSchema = {
  properties: {
    name: { maxLength: 16 },
    receiveFrequency: { minimum: 1000, maximum: 1_300_000_000 },
    transmitFrequency: { minimum: 1000, maximum: 1_300_000_000 },
  },
};

export const thF6NameMap: RadioMemoryMap = {
  version: '1.0.0',
  channelBindings: {
    records: 'channels',
    nameField: 'name',
    receiveFrequency: 'freq',
    transmitFrequency: 'offset',
    receiveTone: 'ctone',
    transmitTone: 'rtone',
  },
  structs: [
    {
      id: 'channels',
      seek: 0,
      count: 400,
      stride: 32,
      fields: [
        { id: 'freq', type: 'u32', value: { kind: 'integer' } },
        { id: 'offset', type: 'u32', value: { kind: 'integer' } },
        {
          id: 'rtone',
          type: 'u8',
          value: { kind: 'ctcss-index', values: [670, 693, 770] },
        },
        {
          id: 'ctone',
          type: 'u8',
          value: { kind: 'ctcss-index', values: [670, 693, 770] },
        },
        {
          id: 'dtcs_code',
          type: 'u8',
          value: { kind: 'dcs-index', values: [23, 25, 754] },
        },
        { id: 'name', type: 'u8', value: { kind: 'ascii', length: 8 } },
      ],
    },
  ],
};

function radio(options: Partial<ChannelValidationRadio> & { bands?: string[] }): ChannelValidationRadio {
  return {
    bands: options.bands,
    memoryMap: options.memoryMap,
    channelSchema: options.channelSchema,
  };
}

function channel(overrides: {
  name?: string;
  receiveFrequency?: number;
  transmitFrequency?: number;
  receiveTone?: RadioTone;
  transmitTone?: RadioTone;
}) {
  return {
    name: overrides.name ?? 'TEST',
    receiveFrequency: Frequency(overrides.receiveFrequency ?? 146_520_000),
    transmitFrequency: Frequency(overrides.transmitFrequency ?? 146_520_000),
    receiveTone: overrides.receiveTone ?? { tone: 0, type: RadioToneType.CTCSS },
    transmitTone: overrides.transmitTone ?? { tone: 0, type: RadioToneType.CTCSS },
  };
}

const technicianLicense = {
  active: true,
  classIds: ['b7c9d9e4-5f0a-4f2d-9c2d-1e3b8e7a8b5f'],
  label: 'Technician',
};

const tmD710Radio = radio({
  bands: ['2m', '1.25m', '70cm', '23cm'],
  memoryMap: thF6NameMap,
  channelSchema: kenwoodSchema,
});

function bandMembershipFindings(findings: ReturnType<typeof validateChannelForRadio>) {
  return findings.filter(
    (finding) => finding.code === 'receive-outside-bands' || finding.code === 'transmit-outside-bands',
  );
}

describe('validateChannelForRadio', () => {
  it('accepts a 2 m simplex channel on a UV-5R with bands', () => {
    const findings = validateChannelForRadio(
      channel({}),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
      technicianLicense,
    );

    expect(findings).toHaveLength(0);
  });

  it('errors on transmit outside declared bands but warns on receive outside bands', () => {
    const findings = validateChannelForRadio(
      channel({
        receiveFrequency: 100_000_000,
        transmitFrequency: 223_500_000,
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'transmit-outside-bands' && finding.level === 'error')).toBe(
      true,
    );
    expect(findings.some((finding) => finding.code === 'receive-outside-bands' && finding.level === 'warning')).toBe(
      true,
    );
  });

  it('errors on GMRS transmit while allowing 70 cm when bands are declared', () => {
    const findings = validateChannelForRadio(
      channel({
        receiveFrequency: 462_562_500,
        transmitFrequency: 462_562_500,
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'transmit-outside-bands')).toBe(true);
    expect(findings.some((finding) => finding.code === 'frequency-outside-range')).toBe(false);
  });

  it('allows 446 MHz when bands are declared even though the schema caps at 174 MHz', () => {
    const findings = validateChannelForRadio(
      channel({
        receiveFrequency: 446_000_000,
        transmitFrequency: 446_000_000,
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.filter((finding) => finding.level === 'error')).toHaveLength(0);
  });

  it('uses schema frequency range when bands are missing', () => {
    const findings = validateChannelForRadio(
      channel({
        receiveFrequency: 146_520_000,
        transmitFrequency: 446_000_000,
      }),
      radio({ memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'frequency-outside-range' && finding.field === 'transmitFrequency')).toBe(
      true,
    );
  });

  it('does not schema-range 223 MHz when bands are missing but the schema window is wide', () => {
    const findings = validateChannelForRadio(
      channel({
        receiveFrequency: 223_500_000,
        transmitFrequency: 223_500_000,
      }),
      radio({ memoryMap: thF6NameMap, channelSchema: kenwoodSchema }),
    );

    expect(findings.some((finding) => finding.code === 'frequency-outside-range')).toBe(false);
  });

  it('warns when the name exceeds the memory map ascii length', () => {
    const findings = validateChannelForRadio(
      channel({ name: '123456789' }),
      radio({ bands: ['2m', '70cm'], memoryMap: thF6NameMap, channelSchema: kenwoodSchema }),
    );

    expect(findings).toContainEqual({
      level: 'warning',
      field: 'name',
      code: 'name-truncated',
      message: 'Name will be truncated to 8 characters.',
    });
  });

  it('warns at 8 characters on a 7-character UV-5R name field', () => {
    const findings = validateChannelForRadio(
      channel({ name: '12345678' }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'name-truncated')).toBe(true);
  });

  it('accepts a DCS code in the UV-5R tone word table', () => {
    const findings = validateChannelForRadio(
      channel({
        transmitTone: { tone: 23, type: RadioToneType.DCS },
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'transmit-tone-not-encodable')).toBe(false);
  });

  it('rejects tones the memory map cannot store', () => {
    const badDcs: RadioTone = { tone: 999, type: RadioToneType.DCS };
    const findings = validateChannelForRadio(
      channel({ transmitTone: badDcs }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'transmit-tone-not-encodable')).toBe(true);
  });

  it('accepts CTCSS 67.0 Hz on a UV-5R tone word and rejects 50.0 Hz', () => {
    const good = validateChannelForRadio(
      channel({
        transmitTone: { tone: CTCSS.TONE_67_0, type: RadioToneType.CTCSS },
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );
    const bad = validateChannelForRadio(
      channel({
        transmitTone: { tone: 500, type: RadioToneType.CTCSS },
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(good.some((finding) => finding.code === 'transmit-tone-not-encodable')).toBe(false);
    expect(bad.some((finding) => finding.code === 'transmit-tone-not-encodable')).toBe(true);
  });

  it('rejects CTCSS tenths missing from a ctcss-index table', () => {
    const findings = validateChannelForRadio(
      channel({
        transmitTone: { tone: 885, type: RadioToneType.CTCSS },
      }),
      radio({ bands: ['2m', '1.25m', '70cm'], memoryMap: thF6NameMap, channelSchema: kenwoodSchema }),
    );

    expect(findings.some((finding) => finding.code === 'transmit-tone-not-encodable')).toBe(true);
  });

  it('warns when inverted DCS is loaded onto a Kenwood without reverse DCS storage', () => {
    const findings = validateChannelForRadio(
      channel({
        transmitTone: { tone: 23, type: RadioToneType.DCS, polarity: 'R' },
      }),
      radio({ bands: ['2m', '1.25m', '70cm'], memoryMap: thF6NameMap, channelSchema: kenwoodSchema }),
    );

    expect(findings.some((finding) => finding.code === 'dcs-polarity-not-stored')).toBe(true);
  });

  it('accepts a DCS code stored in the Kenwood dtcs_code table', () => {
    const findings = validateChannelForRadio(
      channel({
        transmitTone: { tone: 23, type: RadioToneType.DCS },
        receiveTone: { tone: 23, type: RadioToneType.DCS },
      }),
      radio({ bands: ['2m', '1.25m', '70cm'], memoryMap: thF6NameMap, channelSchema: kenwoodSchema }),
    );

    expect(findings.some((finding) => finding.code.endsWith('tone-not-encodable'))).toBe(false);
  });

  it('rejects a DCS code missing from the Kenwood dtcs_code table', () => {
    const findings = validateChannelForRadio(
      channel({
        transmitTone: { tone: 999, type: RadioToneType.DCS },
      }),
      radio({ bands: ['2m', '1.25m', '70cm'], memoryMap: thF6NameMap, channelSchema: kenwoodSchema }),
    );

    expect(findings.some((finding) => finding.code === 'transmit-tone-not-encodable')).toBe(true);
  });

  it('does not flag tones when the memory map is absent', () => {
    const findings = validateChannelForRadio(
      channel({
        transmitTone: { tone: 23, type: RadioToneType.DCS },
      }),
      radio({ bands: ['2m', '70cm'] }),
    );

    expect(findings.some((finding) => finding.code.endsWith('tone-not-encodable'))).toBe(false);
  });

  it('does not warn on a standard 2 m split or on cross-band 146/446', () => {
    const split = validateChannelForRadio(
      channel({
        receiveFrequency: 146_520_000,
        transmitFrequency: 146_520_000 + 600_000,
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );
    const crossBand = validateChannelForRadio(
      channel({
        receiveFrequency: 146_520_000,
        transmitFrequency: 446_000_000,
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(split.some((finding) => finding.code === 'offset-not-standard')).toBe(false);
    expect(crossBand.some((finding) => finding.code === 'offset-not-standard')).toBe(false);
  });

  it('warns on an odd offset within the same band', () => {
    const findings = validateChannelForRadio(
      channel({
        receiveFrequency: 146_520_000,
        transmitFrequency: 146_520_000 + 6_000_000,
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'offset-not-standard')).toBe(true);
  });

  it('warns on transmit outside license privileges when the assessment is active', () => {
    const findings = validateChannelForRadio(
      channel({
        transmitFrequency: 14_200_000,
        receiveFrequency: 14_200_000,
      }),
      radio({ bands: ['20m'], memoryMap: thF6NameMap, channelSchema: kenwoodSchema }),
      technicianLicense,
    );

    expect(findings.some((finding) => finding.code === 'transmit-outside-privileges')).toBe(true);
  });

  it('skips privilege warnings when the license assessment is inactive', () => {
    const findings = validateChannelForRadio(
      channel({
        transmitFrequency: 7_200_000,
        receiveFrequency: 7_200_000,
      }),
      radio({ bands: ['40m'], memoryMap: thF6NameMap, channelSchema: kenwoodSchema }),
      { active: false, classIds: [], label: '' },
    );

    expect(findings.some((finding) => finding.code === 'transmit-outside-privileges')).toBe(false);
  });

  it('allows NOAA weather allocations on TM-D710A without band membership findings', () => {
    const wxFrequencies = [
      { label: 'WX 1', hz: 162_550_000 },
      { label: 'WX 8', hz: 161_650_000 },
      { label: 'WX 10', hz: 163_275_000 },
      { label: 'WX slot 0', hz: 162_400_000 },
    ];

    for (const { hz } of wxFrequencies) {
      const findings = validateChannelForRadio(
        channel({ receiveFrequency: hz, transmitFrequency: hz }),
        tmD710Radio,
      );

      expect(bandMembershipFindings(findings), `expected no band findings at ${hz} Hz`).toHaveLength(0);
    }
  });

  it('does not flag transmit-outside-bands for receive-only channels', () => {
    const findings = validateChannelForRadio(
      channel({ receiveFrequency: 146_520_000, transmitFrequency: 0 }),
      tmD710Radio,
    );

    expect(findings.some((finding) => finding.code === 'transmit-outside-bands')).toBe(false);
  });

  it('still errors when non-weather transmit is outside TM-D710 bands', () => {
    const findings = validateChannelForRadio(
      channel({ receiveFrequency: 130_000_000, transmitFrequency: 130_000_000 }),
      tmD710Radio,
    );

    expect(findings.some((finding) => finding.code === 'transmit-outside-bands' && finding.level === 'error')).toBe(
      true,
    );
  });

  it('rejects lbcd frequencies that need more digits than the field allows', () => {
    const findings = validateChannelForRadio(
      channel({
        receiveFrequency: 9_999_999_990,
        transmitFrequency: 9_999_999_990,
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'frequency-not-encodable')).toBe(true);
  });

  it('accepts 446 MHz on lbcd length 4', () => {
    const findings = validateChannelForRadio(
      channel({
        receiveFrequency: 446_000_000,
        transmitFrequency: 446_000_000,
      }),
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(findings.some((finding) => finding.code === 'frequency-not-encodable')).toBe(false);
  });
});

describe('addToRadioValidationRows', () => {
  it('validates only the channels that fit in free slots', () => {
    const rows = addToRadioValidationRows(
      [
        channel({ name: 'OK', transmitFrequency: 146_520_000, receiveFrequency: 146_520_000 }),
        channel({ name: 'TOOMANY', transmitFrequency: 446_000_000, receiveFrequency: 446_000_000 }),
      ],
      [3, 4, 5],
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]?.slotNumber).toBe(3);
    expect(rows[1]?.slotNumber).toBe(4);
  });

  it('filters rows with validation errors', () => {
    const rows = addToRadioValidationRows(
      [
        channel({ name: 'ABCDEFGH', transmitFrequency: 146_520_000, receiveFrequency: 146_520_000 }),
        channel({ name: 'Bad band', transmitFrequency: 223_500_000, receiveFrequency: 223_500_000 }),
      ],
      [1, 2],
      radio({ bands: ['2m', '70cm'], memoryMap: uv5rMemoryMap, channelSchema: uv5rSchema }),
    );

    const valid = addToRadioRowsWithoutErrors(rows);

    expect(valid).toHaveLength(1);
    expect(valid[0]?.channel.name).toBe('ABCDEFGH');
    expect(partitionChannelFindings(valid[0]!.findings).warnings.length).toBeGreaterThan(0);
  });
});

describe('partitionChannelFindings', () => {
  it('splits errors and warnings', () => {
    const partitioned = partitionChannelFindings([
      { level: 'error', field: 'transmitFrequency', code: 'x', message: 'e' },
      { level: 'warning', field: 'name', code: 'y', message: 'w' },
    ]);

    expect(partitioned.errors).toHaveLength(1);
    expect(partitioned.warnings).toHaveLength(1);
  });
});

describe('channelFitBadgeState', () => {
  it('classifies Fits, Warnings, and Doesn\'t fit', () => {
    expect(channelFitBadgeState([])).toBe('fits');
    expect(
      channelFitBadgeState([{ level: 'warning', field: 'name', code: 'name-truncated', message: 'truncated' }]),
    ).toBe('warnings');
    expect(
      channelFitBadgeState([
        { level: 'warning', field: 'name', code: 'name-truncated', message: 'truncated' },
        { level: 'error', field: 'transmitFrequency', code: 'transmit-outside-bands', message: 'out of band' },
      ]),
    ).toBe('does-not-fit');
  });

  it('treats warnings as fitting and hides rows with errors', () => {
    const warnings = [{ level: 'warning' as const, field: 'name' as const, code: 'name-truncated', message: 'truncated' }];
    const errors = [
      { level: 'error' as const, field: 'transmitFrequency' as const, code: 'transmit-outside-bands', message: 'out of band' },
    ];

    expect(channelFitsRadio([])).toBe(true);
    expect(channelFitsRadio(warnings)).toBe(true);
    expect(channelFitsRadio(errors)).toBe(false);
  });
});
