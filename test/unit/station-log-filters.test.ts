import { describe, expect, it } from 'vitest';
import { createStationLogQso } from '../../app/utils/station-log-db.ts';
import {
  DEFAULT_STATION_LOG_FILTERS,
  hasActiveStationLogFilters,
  matchesStationLogFilters,
  sortStationLogDisplayRows,
  stationLogBandSortValue,
  stationLogFrequencySortValue,
  stationLogPotaSortValue,
  stationLogQuickFilterPills,
} from '../../app/utils/station-log-filters.ts';

function qso(overrides: Record<string, unknown> = {}) {
  return createStationLogQso({
    startedAt: 1_000,
    theirCallsign: 'W1AW',
    mode: 'FM',
    frequencyHz: 146_520_000,
    band: '2m',
    ...overrides,
  });
}

describe('station-log-filters', () => {
  it('matches band, mode, qsl, qrz, and pota filters', () => {
    const contact = qso({ qslSent: true, adifExtra: { QRZCOM_QSO_UPLOAD_STATUS: 'Y' } });

    expect(matchesStationLogFilters(contact, DEFAULT_STATION_LOG_FILTERS)).toBe(true);
    expect(matchesStationLogFilters(contact, { ...DEFAULT_STATION_LOG_FILTERS, bands: ['40M'] })).toBe(false);
    expect(matchesStationLogFilters(contact, { ...DEFAULT_STATION_LOG_FILTERS, modes: ['FM'] })).toBe(true);
    expect(matchesStationLogFilters(contact, { ...DEFAULT_STATION_LOG_FILTERS, qsl: ['sent'] })).toBe(true);
    expect(matchesStationLogFilters(contact, { ...DEFAULT_STATION_LOG_FILTERS, qrz: ['synced'] })).toBe(true);
    expect(matchesStationLogFilters(qso(), { ...DEFAULT_STATION_LOG_FILTERS, potaOnly: true })).toBe(false);
  });

  it('detects active filters', () => {
    expect(hasActiveStationLogFilters(DEFAULT_STATION_LOG_FILTERS)).toBe(false);
    expect(hasActiveStationLogFilters({ ...DEFAULT_STATION_LOG_FILTERS, bands: ['2M'] })).toBe(true);
  });

  it('builds quick filter pills by count', () => {
    const pills = stationLogQuickFilterPills([
      qso({ band: '20m', mode: 'FT8' }),
      qso({ band: '20m', mode: 'FT8' }),
      qso({ band: '40m', mode: 'SSB' }),
    ]);

    expect(pills.find((pill) => pill.value === '20M')?.count).toBe(2);
    expect(pills.some((pill) => pill.kind === 'band')).toBe(true);
    expect(pills.some((pill) => pill.kind === 'mode')).toBe(true);
  });

  it('sorts rows and empty pota values last', () => {
    const rows = [
      qso({ theirCallsign: 'B', startedAt: 2 }),
      qso({ theirCallsign: 'A', startedAt: 1 }),
    ];

    const sorted = sortStationLogDisplayRows(rows, [{ id: 'theirCallsign', desc: false }]);
    expect(sorted[0]?.theirCallsign).toBe('A');

    expect(stationLogBandSortValue(qso({ frequencyHz: 14_000_000 }))).toBeGreaterThan(
      stationLogBandSortValue(qso({ frequencyHz: 7_000_000 })),
    );
    expect(stationLogFrequencySortValue(qso({ frequencyHz: undefined }))).toBe(Number.MAX_SAFE_INTEGER);
    expect(stationLogPotaSortValue(qso())).toBe('\uffff');
  });
});
