import { describe, expect, it } from 'vitest';
import { formatChannelPackUpdated, formatChannelPrintDate } from '../../app/utils/format-date.ts';
import { formatMenuCaptureStatusTimestamp } from '../../app/utils/menu-capture-stepper.ts';
import { propagationPageStatusLine } from '../../app/utils/propagation-page-status.ts';
import { formatBackupTimestampLabel } from '../../app/utils/radio-image-backup.ts';
import { formatStationLogLocalTime } from '../../app/utils/station-log-summary.ts';

const CHICAGO = 'America/Chicago';

describe('migrated time display surfaces', () => {
  const qsoStarted = Date.UTC(2024, 5, 15, 14, 30, 0);

  it('formats station log time in every zone and clock style', () => {
    expect(formatStationLogLocalTime(qsoStarted, { zone: 'local', clock: '24h' }, { timeZone: CHICAGO })).toBe(
      '2024-06-15 09:30 CDT',
    );
    expect(formatStationLogLocalTime(qsoStarted, { zone: 'local', clock: '12h' }, { timeZone: CHICAGO })).toBe(
      '2024-06-15 9:30 AM CDT',
    );
    expect(formatStationLogLocalTime(qsoStarted, { zone: 'utc', clock: '24h' })).toBe('2024-06-15 14:30 UTC');
    expect(formatStationLogLocalTime(qsoStarted, { zone: 'utc', clock: '12h' })).toBe('2024-06-15 2:30 PM UTC');
  });

  it('formats backup labels from a local file stamp through UTC display', () => {
    expect(
      formatBackupTimestampLabel('20261003-171455', { zone: 'utc', clock: '24h' }, { timeZone: CHICAGO }),
    ).toBe('2026-10-03 22:14:55 UTC');
  });

  it('formats menu capture rail timestamps in every zone and clock style', () => {
    const iso = '2026-11-24T14:02:00.000Z';

    expect(formatMenuCaptureStatusTimestamp(iso, { zone: 'local', clock: '24h' }, { timeZone: CHICAGO })).toBe(
      '08:02 CST',
    );
    expect(formatMenuCaptureStatusTimestamp(iso, { zone: 'local', clock: '12h' }, { timeZone: CHICAGO })).toBe(
      '8:02 AM CST',
    );
    expect(formatMenuCaptureStatusTimestamp(iso, { zone: 'utc', clock: '24h' })).toBe('14:02 UTC');
    expect(formatMenuCaptureStatusTimestamp(iso, { zone: 'utc', clock: '12h' })).toBe('2:02 PM UTC');
  });

  it('formats propagation status updated time with preferences', () => {
    const line = propagationPageStatusLine({
      loading: false,
      conditions: { solarFlux: 148, kIndex: 2, fetchedAt: '2026-12-05T16:40:00.000Z' },
      timeDisplay: { zone: 'local', clock: '24h' },
      timeFormatOptions: { timeZone: CHICAGO },
    });

    expect(line).toBe('SFI 148 · K 2 · updated 10:40 CST');

    expect(
      propagationPageStatusLine({
        loading: false,
        conditions: { solarFlux: 148, kIndex: 2, fetchedAt: '2026-12-05T16:40:00.000Z' },
        timeDisplay: { zone: 'utc', clock: '12h' },
      }),
    ).toBe('SFI 148 · K 2 · updated 4:40 PM UTC');
  });

  it('formats channel pack and print dates in the chosen zone without a zone label', () => {
    const iso = '2026-10-17T21:00:00.000Z';

    expect(formatChannelPackUpdated(iso, { zone: 'local', clock: '24h' }, { timeZone: CHICAGO })).toBe('2026-10-17');
    expect(formatChannelPackUpdated(iso, { zone: 'utc', clock: '12h' })).toBe('2026-10-17');
    expect(formatChannelPrintDate(new Date(iso), { zone: 'utc', clock: '24h' })).toBe('2026-10-17');
  });
});
