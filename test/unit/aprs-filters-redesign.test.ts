import { describe, expect, it } from 'vitest';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import { createAprsFoldState, foldAprsLine, type AprsStation } from '~/utils/aprs-stations';
import {
  aprsStationPassesLastHeard,
  filterAprsStations,
} from '~/utils/aprs-station-filter';
import {
  APRS_FILTER_STORAGE_KEY,
  APRS_LAST_HEARD_DEFAULT_MS,
  APRS_LAST_HEARD_MAX_MS,
  APRS_LAST_HEARD_MIN_MS,
  APRS_TYPE_FILTER_STORAGE_KEY,
  aprsStationPassesHeardFilter,
  migrateAprsFilterStoreFromV1,
  readAprsFilterCardState,
} from '~/utils/aprs-type-filter';
import { parseAprsLastHeardCustomValue } from '~/utils/aprs-last-heard';
import { parseMapPageSettings } from '~/utils/map-page-settings';

function stationFrom(line: string, heardAt = '2026-11-07T18:00:00.000Z'): AprsStation {
  const fold = createAprsFoldState();
  foldAprsLine(fold, line, decodeAprsMonitorLine(line), heardAt);

  return fold.stations[0]!;
}

describe('filterAprsStations', () => {
  const direct = stationFrom('N0CALL>APRS:!4903.50N/07201.75W-Direct');
  const digi = stationFrom('W5XYZ>APRS,WIDE1*:!3028.00N/09740.00W-Digi');
  const nowMs = Date.parse('2026-11-07T19:00:00.000Z');

  it('filters by heard path including internet under via digi', () => {
    const internet: AprsStation = {
      ...digi,
      callsign: 'NET1',
      lastHeardAt: new Date(nowMs - 60_000).toISOString(),
      lastHeardInternetAt: new Date(nowMs - 60_000).toISOString(),
      lastHeardDirectAt: undefined,
      lastHeardDigiAt: undefined,
    };

    expect(aprsStationPassesHeardFilter(internet, 'digi', nowMs)).toBe(true);
    expect(aprsStationPassesHeardFilter(internet, 'direct', nowMs)).toBe(false);
    expect(aprsStationPassesHeardFilter(internet, 'any', nowMs)).toBe(true);

    const sentOnly: AprsStation = {
      ...digi,
      callsign: 'SENT',
      lastHeardAt: new Date(nowMs - 60_000).toISOString(),
      lastHeardDirectAt: undefined,
      lastHeardDigiAt: undefined,
      lastHeardInternetAt: undefined,
    };

    expect(aprsStationPassesHeardFilter(sentOnly, 'any', nowMs)).toBe(true);
    expect(aprsStationPassesHeardFilter(sentOnly, 'direct', nowMs)).toBe(false);
    expect(aprsStationPassesHeardFilter(sentOnly, 'digi', nowMs)).toBe(false);

    const rows = filterAprsStations([digi, internet, sentOnly], {
      query: '',
      hiddenTypes: [],
      heard: 'digi',
      lastHeardMs: null,
      nowMs,
    }).map((row) => row.callsign);

    expect(rows).toEqual(['W5XYZ', 'NET1']);
  });

  it('applies last heard window', () => {
    const stale = { ...direct, callsign: 'OLD', lastHeardAt: new Date(nowMs - 25 * 60 * 60_000).toISOString() };

    expect(aprsStationPassesLastHeard(stale, APRS_LAST_HEARD_DEFAULT_MS, nowMs)).toBe(false);
    expect(aprsStationPassesLastHeard(stale, null, nowMs)).toBe(true);
    expect(aprsStationPassesLastHeard({ ...stale, lastHeardAt: new Date(nowMs + 5_000).toISOString() }, 60_000, nowMs)).toBe(true);

    const filtered = filterAprsStations([direct, stale], {
      query: '',
      hiddenTypes: [],
      heard: 'any',
      lastHeardMs: APRS_LAST_HEARD_DEFAULT_MS,
      nowMs,
    });

    expect(filtered.map((row) => row.callsign)).toEqual(['N0CALL']);
  });
});

describe('parseAprsLastHeardCustomValue', () => {
  it('accepts whole numbers within bounds', () => {
    expect(parseAprsLastHeardCustomValue('30', 'min')).toEqual({ ok: true, ms: 30 * 60_000 });
    expect(parseAprsLastHeardCustomValue('2', 'h')).toEqual({ ok: true, ms: 2 * 3_600_000 });
    expect(parseAprsLastHeardCustomValue('365', 'd')).toEqual({ ok: true, ms: APRS_LAST_HEARD_MAX_MS });
  });

  it('rejects fractional, empty, and out-of-range values', () => {
    expect(parseAprsLastHeardCustomValue('1.5', 'h').ok).toBe(false);
    expect(parseAprsLastHeardCustomValue('', 'h').ok).toBe(false);
    expect(parseAprsLastHeardCustomValue('0', 'min').ok).toBe(false);
    expect(parseAprsLastHeardCustomValue(String(APRS_LAST_HEARD_MAX_MS / 60_000 + 1), 'min').ok).toBe(false);
    expect(parseAprsLastHeardCustomValue('0', 'min').ok).toBe(false);
    expect(parseAprsLastHeardCustomValue('1', 'min').ok).toBe(true);
    expect(APRS_LAST_HEARD_MIN_MS).toBe(60_000);
  });
});

describe('aprs filter v1 to v2 migration', () => {
  it('copies legacy card state into list and map with default last heard', () => {
    const storage = {
      data: {} as Record<string, string>,
      getItem(key: string) {
        return this.data[key] ?? null;
      },
      setItem(key: string, value: string) {
        this.data[key] = value;
      },
      removeItem(key: string) {
        delete this.data[key];
      },
    } as Storage;

    storage.setItem(
      APRS_TYPE_FILTER_STORAGE_KEY,
      JSON.stringify({ byCard: { 'card-1': { hiddenTypes: ['wx'], heard: 'direct' } } }),
    );
    expect(storage.getItem(APRS_FILTER_STORAGE_KEY)).toBeNull();

    migrateAprsFilterStoreFromV1(storage);
    expect(storage.getItem(APRS_TYPE_FILTER_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(APRS_FILTER_STORAGE_KEY)).toContain('"version":2');

    const state = readAprsFilterCardState('card-1', storage);
    expect(state.list.heard).toBe('direct');
    expect(state.map.heard).toBe('direct');
    expect(state.list.hiddenTypes).toEqual(['wx']);
    expect(state.map.hiddenTypes).toEqual(['wx']);
    expect(state.list.lastHeardMs).toBe(APRS_LAST_HEARD_DEFAULT_MS);
    expect(state.map.lastHeardMs).toBe(APRS_LAST_HEARD_DEFAULT_MS);
  });
});

describe('map page APRS filter defaults', () => {
  it('defaults heard any and last heard 24h while preserving hidden types', () => {
    const parsed = parseMapPageSettings(
      JSON.stringify({
        aprsHiddenTypes: ['object'],
        aprs: true,
      }),
    );

    expect(parsed.aprsHiddenTypes).toEqual(['object']);
    expect(parsed.aprsHeard).toBe('any');
    expect(parsed.aprsLastHeardMs).toBe(APRS_LAST_HEARD_DEFAULT_MS);
  });
});