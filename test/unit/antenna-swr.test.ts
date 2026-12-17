// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANTENNA_SWR_STORAGE_KEY,
  defaultSwrStore,
  formatSweepPowerW,
  hamBandsOverlappingMHz,
  inferSweepBandId,
  parseSwrFrequencyField,
  parseSwrPowerField,
  parseSwrStore,
  parseSwrValueField,
  plotSwrForChart,
  removeSwrSweepsForAntennas,
  serializeSwrStore,
  sweepBaseLabel,
  swrBandTabIds,
  swrChartXDomain,
  swrChartYDomain,
  swrChartYAxisTickValues,
  swrChartYMax,
  sweepDisplayLabels,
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
    const store: SwrStore = {
      version: 1,
      sweeps: [sampleSweep({ bandId: '2m', powerW: 50 })],
    };
    expect(parseSwrStore(serializeSwrStore(store))).toEqual(store);
  });

  it('drops invalid bandId and powerW on parse', () => {
    const raw = JSON.stringify({
      version: 1,
      sweeps: [
        {
          ...sampleSweep(),
          bandId: 'not-a-band',
          powerW: 5000,
        },
      ],
    });

    const parsed = parseSwrStore(raw);

    expect(parsed.sweeps[0]?.bandId).toBeUndefined();
    expect(parsed.sweeps[0]?.powerW).toBeUndefined();
  });

  it('normalizes powerW to one decimal within range', () => {
    const raw = JSON.stringify({
      version: 1,
      sweeps: [{ ...sampleSweep(), powerW: 50.04 }],
    });

    expect(parseSwrStore(raw).sweeps[0]?.powerW).toBe(50);
    expect(parseSwrStore(JSON.stringify({ version: 1, sweeps: [{ ...sampleSweep(), powerW: 0.55 }] })).sweeps[0]?.powerW).toBe(0.6);
  });

  it('infers bandId from median frequency when antenna bands are provided', () => {
    const store: SwrStore = {
      version: 1,
      sweeps: [
        sampleSweep({
          readings: [
            { freqMHz: 14.1, swr: 1.5 },
            { freqMHz: 14.2, swr: 1.4 },
          ],
        }),
      ],
    };
    const bands = new Map<string, readonly ['40m', '20m', '10m']>([['ant-1', ['40m', '20m', '10m']]]);
    const parsed = parseSwrStore(serializeSwrStore(store), undefined, bands);

    expect(parsed.sweeps[0]?.bandId).toBe('20m');
  });

  it('leaves sweep unassigned when median fits no antenna band', () => {
    const store: SwrStore = {
      version: 1,
      sweeps: [sampleSweep({ readings: [{ freqMHz: 28.5, swr: 1.5 }] })],
    };
    const bands = new Map([['ant-1', ['40m', '20m'] as const]]);

    expect(parseSwrStore(serializeSwrStore(store), undefined, bands).sweeps[0]?.bandId).toBeUndefined();
  });

  it('leaves sweep unassigned when there are no readings', () => {
    const store: SwrStore = { version: 1, sweeps: [sampleSweep({ readings: [] })] };
    const bands = new Map([['ant-1', ['20m'] as const]]);

    expect(parseSwrStore(serializeSwrStore(store), undefined, bands).sweeps[0]?.bandId).toBeUndefined();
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

describe('antenna-swr band inference', () => {
  it('uses median frequency and antenna band order', () => {
    expect(
      inferSweepBandId(
        [
          { freqMHz: 14.05, swr: 2 },
          { freqMHz: 14.25, swr: 1.5 },
        ],
        ['10m', '20m'],
      ),
    ).toBe('20m');
  });
});

describe('antenna-swr power field', () => {
  it('rejects out-of-range and too many decimals', () => {
    expect(parseSwrPowerField('0')).toEqual({ error: 'Power must be 0.1–1500 W' });
    expect(parseSwrPowerField('2000')).toEqual({ error: 'Power must be 0.1–1500 W' });
    expect(parseSwrPowerField('5.25')).toEqual({ error: 'Power must be 0.1–1500 W' });
    expect(parseSwrPowerField('0.5')).toEqual({ value: 0.5 });
  });

  it('treats blank as not recorded', () => {
    expect(parseSwrPowerField('')).toEqual({ blank: true });
    expect(parseSwrPowerField('   ')).toEqual({ blank: true });
  });
});

describe('sweep base label', () => {
  it('joins date, power and note without blank parts', () => {
    expect(sweepBaseLabel(sampleSweep())).toBe('2026-12-15');
    expect(sweepBaseLabel(sampleSweep({ powerW: 50 }))).toBe('2026-12-15 · 50 W');
    expect(sweepBaseLabel(sampleSweep({ powerW: 0.5, note: 'tune' }))).toBe('2026-12-15 · 0.5 W · tune');
    expect(formatSweepPowerW(50)).toBe('50 W');
    expect(formatSweepPowerW(0.5)).toBe('0.5 W');
  });
});

describe('swr band tabs', () => {
  it('keeps bands with sweeps after removal from antenna', () => {
    const sweeps = [sampleSweep({ bandId: '10m' })];
    const tabs = swrBandTabIds(['40m', '20m'], sweeps);

    expect(tabs.bandIds).toEqual(['40m', '20m', '10m']);
    expect(tabs.showUnassigned).toBe(false);
  });

  it('shows unassigned when a sweep has no band', () => {
    const tabs = swrBandTabIds(['20m'], [sampleSweep(), sampleSweep({ id: 'two', bandId: '20m' })]);

    expect(tabs.showUnassigned).toBe(true);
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

describe('sweep display labels', () => {
  it('disambiguates duplicate dates and leaves distinct dates or notes alone', () => {
    const sweeps = [
      sampleSweep({ id: 'a', date: '2026-12-10', createdAt: 1 }),
      sampleSweep({ id: 'b', date: '2026-12-11', createdAt: 2 }),
      sampleSweep({ id: 'c', date: '2026-12-15', createdAt: 3 }),
      sampleSweep({ id: 'd', date: '2026-12-15', createdAt: 4 }),
      sampleSweep({ id: 'e', date: '2026-12-15', createdAt: 5 }),
      sampleSweep({ id: 'f', date: '2026-12-15', note: 'morning', createdAt: 6 }),
      sampleSweep({ id: 'g', date: '2026-12-15', note: 'evening', createdAt: 7 }),
    ];

    const labels = sweepDisplayLabels(sweeps);

    expect(labels.get('a')).toBe('2026-12-10');
    expect(labels.get('b')).toBe('2026-12-11');
    expect(labels.get('c')).toBe('2026-12-15 (1)');
    expect(labels.get('d')).toBe('2026-12-15 (2)');
    expect(labels.get('e')).toBe('2026-12-15 (3)');
    expect(labels.get('f')).toBe('2026-12-15 · morning');
    expect(labels.get('g')).toBe('2026-12-15 · evening');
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

  it('aligns y-axis tick values with min at 1', () => {
    expect(swrChartYAxisTickValues(10, 2)).toEqual([1, 2, 4, 6, 8, 10]);
    expect(swrChartYAxisTickValues(3, 0.5)).toEqual([1, 1.5, 2, 2.5, 3]);
    expect(swrChartYAxisTickValues(5, 1)).toEqual([1, 2, 3, 4, 5]);
  });

  it('auto-scales the y max from plotted values', () => {
    expect(swrChartYMax([1.3, 1.8, 2.1], false)).toEqual({
      yMax: 3,
      showTopClampLabel: false,
      interval: 0.5,
    });
    expect(swrChartYMax([4.2], false).yMax).toBe(5);
    expect(swrChartYMax([10], true)).toEqual({
      yMax: 10,
      showTopClampLabel: true,
      interval: 2,
    });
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

});
