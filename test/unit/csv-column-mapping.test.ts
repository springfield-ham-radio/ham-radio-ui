import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Frequency, RadioToneType } from '@springfield/ham-radio-api';
import {
  CSV_COLUMN_MAPPINGS_STORAGE_KEY,
  csvHeaderSignature,
  deleteCsvColumnMappingPreset,
  matchCsvColumnMappingPreset,
  parseMappedChannelsCsv,
  readCsvColumnMappingPresets,
  renameCsvColumnMappingPreset,
  saveCsvColumnMappingPreset,
} from '../../app/utils/csv-column-mapping.ts';
import { maidenheadToPoint } from '../../app/utils/location-format.ts';

describe('csv-column-mapping', () => {
  const memory = new Map<string, string>();

  beforeEach(() => {
    memory.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
      removeItem: (key: string) => {
        memory.delete(key);
      },
      clear: () => {
        memory.clear();
      },
    });
  });

  afterEach(() => {
    memory.clear();
    vi.unstubAllGlobals();
  });

  it('normalizes header signatures and keeps column order', () => {
    expect(csvHeaderSignature(['RX MHz', 'TX-MHz', 'Name'])).toBe('rx_mhz|tx_mhz|name');
    expect(csvHeaderSignature(['Name', 'RX MHz'])).not.toBe(csvHeaderSignature(['RX MHz', 'Name']));
  });

  it('maps a separate TX MHz column', () => {
    const parsed = parseMappedChannelsCsv('Name,RX,TX\nSimplex,146.520,146.520\n', {
      columnMap: { name: 'Name', rxFrequency: 'RX', txFrequency: 'TX' },
      txMode: 'tx-column',
      rowKind: 'channel',
    });

    expect(parsed.channels).toHaveLength(1);
    expect(parsed.channels[0]?.receiveFrequency).toBe(Frequency(146_520_000));
    expect(parsed.channels[0]?.transmitFrequency).toBe(Frequency(146_520_000));
    expect(parsed.kinds[0]).toBe('channel');
    expect(parsed.sourceKeys[0]).toBeUndefined();
  });

  it('maps CHIRP-style Duplex and Offset onto TX', () => {
    const parsed = parseMappedChannelsCsv('RX,Duplex,Offset\n146.940,-,0.600\n', {
      columnMap: { rxFrequency: 'RX', duplex: 'Duplex', offset: 'Offset' },
      txMode: 'chirp-duplex',
      rowKind: 'repeater',
    });

    expect(parsed.channels[0]?.receiveFrequency).toBe(Frequency(146_940_000));
    expect(parsed.channels[0]?.transmitFrequency).toBe(Frequency(146_340_000));
    expect(parsed.kinds[0]).toBe('repeater');
  });

  it('maps RepeaterBook Input Freq and falls back to RX for simplex', () => {
    const parsed = parseMappedChannelsCsv('Frequency,Input Freq,Call\n146.940,146.340,W5KA\n146.520,,W5XYZ\n', {
      columnMap: { rxFrequency: 'Frequency', inputFrequency: 'Input Freq', callsign: 'Call' },
      txMode: 'repeaterbook-input',
      rowKind: 'repeater',
    });

    expect(parsed.channels[0]?.transmitFrequency).toBe(Frequency(146_340_000));
    expect(parsed.channels[1]?.transmitFrequency).toBe(Frequency(146_520_000));
    expect(parsed.callsigns).toEqual(['W5KA', 'W5XYZ']);
  });

  it('parses combined and split tones, including inverted DCS 023R', () => {
    const combined = parseMappedChannelsCsv('RX,TX,Tone\n146.940,146.340,023R\n147.000,147.000,88.5\n', {
      columnMap: { rxFrequency: 'RX', txFrequency: 'TX', txTone: 'Tone', rxTone: 'Tone' },
      txMode: 'tx-column',
      rowKind: 'channel',
    });

    expect(combined.channels[0]?.transmitTone).toEqual({
      tone: 23,
      type: RadioToneType.DCS,
      polarity: 'R',
    });
    expect(combined.channels[1]?.transmitTone).toEqual({ tone: 885, type: RadioToneType.CTCSS });

    const split = parseMappedChannelsCsv('RX,TX,tx_tone_type,tx_tone,rx_tone_type,rx_tone\n146.520,146.520,DCS,023R,CTCSS,88.5\n', {
      columnMap: {
        rxFrequency: 'RX',
        txFrequency: 'TX',
        txToneType: 'tx_tone_type',
        txToneValue: 'tx_tone',
        rxToneType: 'rx_tone_type',
        rxToneValue: 'rx_tone',
      },
      txMode: 'tx-column',
      rowKind: 'channel',
    });

    expect(split.channels[0]?.transmitTone).toEqual({
      tone: 23,
      type: RadioToneType.DCS,
      polarity: 'R',
    });
    expect(split.channels[0]?.receiveTone).toEqual({ tone: 885, type: RadioToneType.CTCSS });
  });

  it('maps latitude/longitude and Maidenhead grid', () => {
    const coords = parseMappedChannelsCsv('RX,TX,Lat,Lon\n146.940,146.340,30.27,-97.74\n', {
      columnMap: { rxFrequency: 'RX', txFrequency: 'TX', latitude: 'Lat', longitude: 'Lon' },
      txMode: 'tx-column',
      rowKind: 'repeater',
    });

    expect(coords.latitudes[0]).toBeCloseTo(30.27);
    expect(coords.longitudes[0]).toBeCloseTo(-97.74);

    const grid = parseMappedChannelsCsv('RX,TX,Grid\n146.940,146.340,EM10\n', {
      columnMap: { rxFrequency: 'RX', txFrequency: 'TX', grid: 'Grid' },
      txMode: 'tx-column',
      rowKind: 'repeater',
    });
    const point = maidenheadToPoint('EM10');

    expect(grid.latitudes[0]).toBeCloseTo(point!.latitude);
    expect(grid.longitudes[0]).toBeCloseTo(point!.longitude);
  });

  it('maps use, on-air, and row kind', () => {
    const parsed = parseMappedChannelsCsv('RX,TX,Use,Status,Call\n146.940,146.340,OPEN,On-air,W5KA\n', {
      columnMap: {
        rxFrequency: 'RX',
        txFrequency: 'TX',
        use: 'Use',
        onAir: 'Status',
        callsign: 'Call',
      },
      txMode: 'tx-column',
      rowKind: 'repeater',
    });

    expect(parsed.uses[0]).toBe('open');
    expect(parsed.onAir[0]).toBe(true);
    expect(parsed.kinds[0]).toBe('repeater');
    expect(parsed.callsigns[0]).toBe('W5KA');
  });

  it('skips invalid rows and reports line, column, and problem', () => {
    const parsed = parseMappedChannelsCsv('RX,TX\n146.520,146.520\nbad,146.520\n146.940,nope\n', {
      columnMap: { rxFrequency: 'RX', txFrequency: 'TX' },
      txMode: 'tx-column',
      rowKind: 'channel',
    });

    expect(parsed.channels).toHaveLength(1);
    expect(parsed.issues).toEqual([
      { line: 3, column: 'RX', reason: 'Invalid receive frequency' },
      { line: 4, column: 'TX', reason: 'Invalid transmit frequency' },
    ]);
  });

  it('saves, renames, deletes, and auto-matches presets in localStorage', () => {
    const signature = csvHeaderSignature(['RX', 'Offset', 'Duplex', 'CTCSS', 'Grid']);
    saveCsvColumnMappingPreset({
      name: 'My OEM CSV',
      headerSignature: signature,
      columnMap: { rxFrequency: 'RX', duplex: 'Duplex', offset: 'Offset', txTone: 'CTCSS', grid: 'Grid' },
      txMode: 'chirp-duplex',
      rowKind: 'repeater',
    });

    const stored = readCsvColumnMappingPresets();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.name).toBe('My OEM CSV');
    expect(memory.get(CSV_COLUMN_MAPPINGS_STORAGE_KEY)).toContain('My OEM CSV');
    expect(matchCsvColumnMappingPreset(signature, stored)?.name).toBe('My OEM CSV');
    expect(matchCsvColumnMappingPreset('other', stored)).toBeUndefined();

    renameCsvColumnMappingPreset(stored[0]!.id, 'Club OEM');
    expect(readCsvColumnMappingPresets()[0]?.name).toBe('Club OEM');

    deleteCsvColumnMappingPreset(stored[0]!.id);
    expect(readCsvColumnMappingPresets()).toEqual([]);
  });
});
