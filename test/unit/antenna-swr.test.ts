import { describe, expect, it } from 'vitest';
import {
  antennaIdsFromRadioDelete,
  antennaIdsFromStationDelete,
  defaultSwrStore,
  hamBandsOverlappingMHz,
  parseSwrFrequencyMHz,
  parseSwrStore,
  parseSwrValue,
  plotSwrReading,
  pruneSwrStoreToAntennas,
  removeSweepsForAntennaIds,
  serializeSwrStore,
  swrChartScales,
  swrDuplicateFrequencyError,
  swrFrequencyFieldError,
  swrValueFieldError,
  type SwrStore,
  type SwrSweep,
} from '../../app/utils/antenna-swr.ts';

function sampleSweep(overrides: Partial<SwrSweep> = {}): SwrSweep {
  const now = 1_700_000_000_000;

  return {
    id: 'sweep-1',
    antennaId: 'ant-1',
    date: '2026-12-15',
    note: 'trim',
    readings: [
      { freqMHz: 144, swr: 1.8 },
      { freqMHz: 146, swr: 1.3 },
    ],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('antenna-swr store', () => {
  it('parses and serializes version 1 sweeps', () => {
    const store: SwrStore = { version: 1, sweeps: [sampleSweep()] };
    const parsed = parseSwrStore(serializeSwrStore(store));
    expect(parsed).toEqual(store);
  });

  it('drops corrupt JSON and wrong versions', () => {
    expect(parseSwrStore('{not json')).toEqual(defaultSwrStore());
    expect(parseSwrStore(JSON.stringify({ version: 2, sweeps: [] }))).toEqual(defaultSwrStore());
  });

  it('prunes orphan sweeps when valid antenna ids are provided', () => {
    const store: SwrStore = {
      version: 1,
      sweeps: [sampleSweep(), sampleSweep({ id: 'sweep-2', antennaId: 'missing' })],
    };

    expect(parseSwrStore(serializeSwrStore(store), new Set(['ant-1']))).toEqual({
      version: 1,
      sweeps: [sampleSweep()],
    });
  });

  it('prunes orphans from a loaded store', () => {
    const store: SwrStore = {
      version: 1,
      sweeps: [sampleSweep({ antennaId: 'gone' })],
    };

    expect(pruneSwrStoreToAntennas(store, ['ant-1']).sweeps).toEqual([]);
  });
});

describe('antenna-swr validation', () => {
  it('enforces frequency range and MHz parsing', () => {
    expect(swrFrequencyFieldError('abc')).toBe('Enter a frequency in MHz');
    expect(swrFrequencyFieldError('0.05')).toMatch(/0.1/);
    expect(parseSwrFrequencyMHz('146.52')).toBe(146.52);
  });

  it('enforces SWR bounds and decimals', () => {
    expect(swrValueFieldError('abc')).toBe('Enter a valid SWR');
    expect(swrValueFieldError('0.9')).toMatch(/1/);
    expect(swrValueFieldError('1.234')).toMatch(/decimal/);
    expect(parseSwrValue('2.10')).toBe(2.1);
  });

  it('rejects duplicate frequencies within a sweep', () => {
    expect(swrDuplicateFrequencyError(146, [{ freqMHz: 146, swr: 1.2 }])).toMatch(/Duplicate/);
  });
});

describe('antenna-swr delete cascade helpers', () => {
  const antennas = [
    { id: 'site-1', stationId: 'station-a' },
    { id: 'site-2', stationId: 'station-a' },
    { id: 'whip-1', radioId: 'radio-a' },
  ];

  it('counts sweeps for antennas removed with a station or radio', () => {
    const store: SwrStore = {
      version: 1,
      sweeps: [
        sampleSweep({ antennaId: 'site-1' }),
        sampleSweep({ id: 'sweep-2', antennaId: 'whip-1' }),
      ],
    };

    const stationIds = antennaIdsFromStationDelete(antennas, 'station-a');
    expect(stationIds).toEqual(['site-1', 'site-2']);

    const radioIds = antennaIdsFromRadioDelete(antennas, 'radio-a');
    expect(radioIds).toEqual(['whip-1']);

    expect(removeSweepsForAntennaIds(store, stationIds).sweeps).toEqual([
      sampleSweep({ id: 'sweep-2', antennaId: 'whip-1' }),
    ]);
  });
});

describe('swr chart math', () => {
  it('pads the x axis by 2% and caps y at 10', () => {
    const scales = swrChartScales([144, 148], [1.8, 15]);
    expect(scales.yMax).toBe(10);
    expect(scales.xMinMHz).toBeCloseTo(144 - (4 * 0.02), 5);
    expect(scales.xMaxMHz).toBeCloseTo(148 + (4 * 0.02), 5);
    expect(scales.yMax).toBe(Math.min(10, Math.max(3, 15)));
  });

  it('raises the y axis to at least 3', () => {
    expect(swrChartScales([146], [1.2]).yMax).toBe(3);
  });

  it('marks readings above 10 as off scale for plotting', () => {
    const plotted = plotSwrReading({ freqMHz: 146, swr: 12 });
    expect(plotted.plotSwr).toBe(10);
    expect(plotted.offScale).toBe(true);
  });

  it('returns overlapping ham bands across the x range', () => {
    const overlays = hamBandsOverlappingMHz(143, 149);
    expect(overlays.some((overlay) => overlay.band.id === '2m')).toBe(true);
    expect(overlays.find((overlay) => overlay.band.id === '2m')?.startMHz).toBeGreaterThanOrEqual(143);
  });
});
