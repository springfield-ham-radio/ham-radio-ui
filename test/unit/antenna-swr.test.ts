import { describe, expect, it } from 'vitest';
import {
  defaultSwrStore,
  freqMHzFromSwrField,
  hamBandsOverlappingMHz,
  parseSwrStore,
  parseSwrValue,
  plotSwrForChart,
  pruneSwrStoreToAntennas,
  removeSweepsForAntennaIds,
  serializeSwrStore,
  swrChartScales,
  swrChartXDomain,
  swrChartYDomain,
  swrDuplicateFrequencyError,
  swrFrequencyFieldError,
  swrSweepDeletePhrase,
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
    expect(parseSwrStore(serializeSwrStore(store))).toEqual(store);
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

  it('removes sweeps when antenna ids are dropped', () => {
    const store: SwrStore = {
      version: 1,
      sweeps: [
        sampleSweep({ antennaId: 'ant-1' }),
        sampleSweep({ id: 'sweep-2', antennaId: 'ant-2' }),
      ],
    };

    expect(removeSweepsForAntennaIds(store, ['ant-1']).sweeps).toEqual([
      sampleSweep({ id: 'sweep-2', antennaId: 'ant-2' }),
    ]);
  });
});

describe('antenna-swr validation', () => {
  it('enforces frequency range and MHz parsing', () => {
    expect(swrFrequencyFieldError('abc')).toBe('Enter a frequency in MHz');
    expect(swrFrequencyFieldError('0.05')).toMatch(/0.1/);
    expect(freqMHzFromSwrField('146.52')).toBe(146.52);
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

describe('swr delete confirm phrase', () => {
  it('should omit text when there are no sweeps', () => {
    expect(swrSweepDeletePhrase(0)).toBe('');
  });

  it('should use singular sweep text for one sweep', () => {
    expect(swrSweepDeletePhrase(1)).toBe(' and its 1 SWR sweep');
  });

  it('should pluralize for multiple sweeps', () => {
    expect(swrSweepDeletePhrase(2)).toBe(' and its 2 SWR sweeps');
  });
});

describe('swr chart math', () => {
  it('pads a multi-point x domain by 2%', () => {
    const domain = swrChartXDomain([144, 148]);
    expect(domain.xMinMHz).toBeCloseTo(144 - (4 * 0.02), 5);
    expect(domain.xMaxMHz).toBeCloseTo(148 + (4 * 0.02), 5);
  });

  it('pads a single reading x domain', () => {
    const domain = swrChartXDomain([146]);
    const pad = 146 * 0.02 * 0.02;
    expect(domain.xMinMHz).toBeCloseTo(146 - pad, 5);
    expect(domain.xMaxMHz).toBeCloseTo(146 + pad, 5);
  });

  it('raises y to at least 3 and caps at 10', () => {
    expect(swrChartYDomain([1.2]).yMax).toBe(3);
    expect(swrChartYDomain([15]).yMax).toBe(10);
  });

  it('combines x and y scales', () => {
    const scales = swrChartScales([146], [12]);
    expect(scales.yMax).toBe(10);
    expect(scales.yMin).toBe(1);
  });

  it('marks readings above 10 for plotting', () => {
    const plotted = plotSwrForChart({ freqMHz: 146, swr: 12 });
    expect(plotted.plotSwr).toBe(10);
    expect(plotted.offScale).toBe(true);
  });

  it('returns overlapping ham bands across the x range', () => {
    const overlays = hamBandsOverlappingMHz(143, 149);
    expect(overlays.some((overlay) => overlay.id === '2m')).toBe(true);
    expect(overlays.find((overlay) => overlay.id === '2m')?.startMHz).toBeGreaterThanOrEqual(143);
  });
});
