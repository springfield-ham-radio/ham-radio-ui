// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANTENNA_SWR_STORAGE_KEY,
  defaultSwrStore,
  hamBandsOverlappingMHz,
  parseSwrFrequencyField,
  parseSwrStore,
  parseSwrValueField,
  plotSwrForChart,
  removeSwrSweepsForAntennas,
  serializeSwrStore,
  swrChartXDomain,
  swrChartXTicks,
  swrChartYDomain,
  swrChartYTicks,
  swrDuplicateFrequencyError,
  swrSweepDeletePhrase,
  todayIsoDate,
  writeSwrStore,
  type SwrStore,
  type SwrSweep,
} from '../../app/utils/antenna-swr.ts';

function sampleSweep(overrides: Partial<SwrSweep> = {}): SwrSweep {
  const now = 1_700_000_000_000;

  return {
    id: 'sweep-1',
    antennaId: 'ant-1',
    date: '2026-12-15',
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
  beforeEach(() => {
    localStorage.clear();
  });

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

  it('removes sweeps for dropped antenna ids in localStorage', () => {
    writeSwrStore({
      version: 1,
      sweeps: [sampleSweep(), sampleSweep({ id: 'sweep-2', antennaId: 'ant-2' })],
    });

    removeSwrSweepsForAntennas(['ant-1']);

    expect(JSON.parse(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY)!).sweeps).toHaveLength(1);
  });
});

describe('antenna-swr validation', () => {
  it('parses frequency using channel-edit plus SWR range', () => {
    expect(parseSwrFrequencyField('abc')).toEqual({ error: 'Enter a frequency in MHz' });
    expect(parseSwrFrequencyField('0.05')).toMatchObject({ error: expect.stringContaining('0.1') });
    expect(parseSwrFrequencyField('146.52')).toEqual({ value: 146.52 });
  });

  it('parses SWR with a decimal regex', () => {
    expect(parseSwrValueField('abc')).toEqual({ error: 'Enter a valid SWR' });
    expect(parseSwrValueField('0.9')).toMatchObject({ error: expect.stringContaining('1') });
    expect(parseSwrValueField('1e1')).toEqual({ error: 'Enter a valid SWR' });
    expect(parseSwrValueField('2.10')).toEqual({ value: 2.1 });
  });

  it('rejects duplicate frequencies within a sweep', () => {
    expect(swrDuplicateFrequencyError(146, [{ freqMHz: 146, swr: 1.2 }])).toMatch(/Duplicate/);
  });
});

describe('todayIsoDate', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Chicago');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('should use the local calendar date, not UTC', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T06:30:00Z'));

    expect(todayIsoDate()).toBe('2026-12-15');
  });
});

describe('swr delete confirm phrase', () => {
  it('should use singular sweep text for one sweep', () => {
    expect(swrSweepDeletePhrase(1)).toBe(' and its 1 SWR sweep');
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

  it('marks readings above 10 for plotting', () => {
    const plotted = plotSwrForChart({ freqMHz: 146, swr: 12 });
    expect(plotted.plotSwr).toBe(10);
    expect(plotted.offScale).toBe(true);
  });

  it('returns overlapping ham bands across the x range', () => {
    const overlays = hamBandsOverlappingMHz(143, 149);
    expect(overlays.some((overlay) => overlay.id === '2m')).toBe(true);
  });

  it('chooses round MHz ticks inside the padded domain', () => {
    const domain = swrChartXDomain([144, 148]);
    const ticks = swrChartXTicks(domain.xMinMHz, domain.xMaxMHz);
    const labels = ticks.map((tick) => tick.label);

    expect(ticks.length).toBeGreaterThanOrEqual(4);
    expect(ticks.length).toBeLessThanOrEqual(7);
    expect(labels).toContain('144');
    expect(labels).toContain('148');
    expect(labels.every((label) => !label.includes('.'))).toBe(true);
  });

  it('labels the top y tick >10 when readings exceed 10', () => {
    expect(swrChartYTicks(3, false).map((tick) => tick.label)).toEqual(['1.0', '1.5', '2.0', '3.0']);
    expect(swrChartYTicks(10, true).find((tick) => tick.value === 10)?.label).toBe('>10');
    expect(swrChartYTicks(10, false).find((tick) => tick.value === 10)?.label).toBe('10');
  });
});
