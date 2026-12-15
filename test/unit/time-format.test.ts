import { describe, expect, it, vi } from 'vitest';
import {
  formatDate,
  formatDateTime,
  formatTime,
  resetNaiveIsoWarningForTests,
  tooltip,
  zoneLabel,
} from '../../app/utils/time-format.ts';

const CHICAGO = 'America/Chicago';
const decNoonUtc = Date.UTC(2026, 11, 12, 18, 0, 0);
const decAfternoonUtc = '2026-12-12T21:05:42.000Z';
const julyAfternoonUtc = '2026-07-12T21:05:42.000Z';
const chicagoMidnight = '2026-12-12T06:00:00.000Z';
const localSettings = { zone: 'local' as const, clock: '24h' as const };

describe('time formatter', () => {
  it('formats local 24-hour date and time with seconds', () => {
    expect(formatDateTime(decAfternoonUtc, localSettings, { seconds: true, timeZone: CHICAGO })).toBe(
      '2026-12-12 15:05:42 CST',
    );
    expect(formatTime(decAfternoonUtc, localSettings, { timeZone: CHICAGO })).toBe('15:05 CST');
    expect(formatDate(decAfternoonUtc, localSettings, { timeZone: CHICAGO })).toBe('2026-12-12');
  });

  it('formats local 12-hour clock with seconds before AM/PM', () => {
    const settings = { zone: 'local' as const, clock: '12h' as const };

    expect(formatDateTime(decAfternoonUtc, settings, { seconds: true, timeZone: CHICAGO })).toBe(
      '2026-12-12 3:05:42 PM CST',
    );
    expect(formatTime(decAfternoonUtc, settings, { timeZone: CHICAGO })).toBe('3:05 PM CST');
    expect(formatTime(chicagoMidnight, settings, { seconds: true, timeZone: CHICAGO })).toBe('12:00:00 AM CST');
    expect(formatTime(decNoonUtc, settings, { seconds: true, timeZone: CHICAGO })).toBe('12:00:00 PM CST');
  });

  it('formats 24-hour midnight and noon in local mode', () => {
    expect(formatTime(chicagoMidnight, localSettings, { seconds: true, timeZone: CHICAGO })).toBe('00:00:00 CST');
    expect(formatTime(decNoonUtc, localSettings, { seconds: true, timeZone: CHICAGO })).toBe('12:00:00 CST');
  });

  it('formats UTC mode with both clock styles', () => {
    expect(formatDateTime(decAfternoonUtc, { zone: 'utc', clock: '24h' }, { seconds: true })).toBe(
      '2026-12-12 21:05:42 UTC',
    );
    expect(formatDateTime(decAfternoonUtc, { zone: 'utc', clock: '12h' }, { seconds: true })).toBe(
      '2026-12-12 9:05:42 PM UTC',
    );
    expect(formatTime(decAfternoonUtc, { zone: 'utc', clock: '24h' })).toBe('21:05 UTC');
  });

  it('rolls the date in the chosen zone', () => {
    const eveningCst = '2026-12-13T01:00:00.000Z';

    expect(formatDateTime(eveningCst, localSettings, { seconds: true, timeZone: CHICAGO })).toBe(
      '2026-12-12 19:00:00 CST',
    );
    expect(formatDateTime(eveningCst, { zone: 'utc', clock: '24h' }, { seconds: true })).toBe(
      '2026-12-13 01:00:00 UTC',
    );
  });

  it('uses CDT in summer and CST in winter for local zone labels', () => {
    expect(zoneLabel(localSettings, { timeZone: CHICAGO }, julyAfternoonUtc)).toBe('CDT');
    expect(formatDateTime(julyAfternoonUtc, localSettings, { seconds: true, timeZone: CHICAGO })).toContain('CDT');
    expect(zoneLabel(localSettings, { timeZone: CHICAGO }, decAfternoonUtc)).toBe('CST');
    expect(zoneLabel({ zone: 'utc', clock: '24h' }, {}, decAfternoonUtc)).toBe('UTC');
  });

  it('returns the other zone in tooltip with seconds', () => {
    expect(tooltip(decAfternoonUtc, localSettings, { timeZone: CHICAGO })).toBe('2026-12-12 21:05:42 UTC');
    expect(tooltip(decAfternoonUtc, { zone: 'utc', clock: '12h' }, { timeZone: CHICAGO })).toBe(
      '2026-12-12 3:05:42 PM CST',
    );
    expect(tooltip('2026-12-12T00:00:00Z', { zone: 'local', clock: '12h' }, { timeZone: CHICAGO })).toBe(
      '2026-12-12 12:00:00 AM UTC',
    );
    expect(tooltip('2026-12-12T12:00:00Z', { zone: 'local', clock: '12h' }, { timeZone: CHICAGO })).toBe(
      '2026-12-12 12:00:00 PM UTC',
    );
    expect(tooltip('2026-12-12T06:00:00Z', { zone: 'utc', clock: '12h' }, { timeZone: CHICAGO })).toBe(
      '2026-12-12 12:00:00 AM CST',
    );
    expect(tooltip('2026-12-12T18:00:00Z', { zone: 'utc', clock: '12h' }, { timeZone: CHICAGO })).toBe(
      '2026-12-12 12:00:00 PM CST',
    );
  });

  it('shows invalid input unchanged', () => {
    expect(formatDateTime('not-a-date', localSettings, { timeZone: CHICAGO })).toBe('not-a-date');
    expect(formatTime(Number.NaN, { zone: 'utc', clock: '24h' })).toBe('NaN');
    expect(formatDateTime(new Date(Number.NaN), localSettings, { timeZone: CHICAGO })).toBe('Invalid Date');
  });

  it('accepts epoch milliseconds and Date values', () => {
    expect(formatTime(decNoonUtc, { zone: 'utc', clock: '24h' }, { seconds: true })).toBe('18:00:00 UTC');
    expect(formatTime(new Date(decNoonUtc), { zone: 'utc', clock: '24h' }, { seconds: true })).toBe('18:00:00 UTC');
  });

  it('treats naive ISO strings as UTC once and ignores garbage', () => {
    resetNaiveIsoWarningForTests();
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(formatTime('2026-12-12T21:05:42', { zone: 'utc', clock: '24h' }, { seconds: true })).toBe('21:05:42 UTC');
    expect(warned).toHaveBeenCalledTimes(1);
    expect(formatTime('hello', { zone: 'utc', clock: '24h' })).toBe('hello');
    expect(warned).toHaveBeenCalledTimes(1);

    warned.mockRestore();
  });

  it('parses a space-separated naive instant as UTC in local mode', () => {
    resetNaiveIsoWarningForTests();
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(formatTime('2026-12-12 21:05:42', localSettings, { seconds: true, timeZone: CHICAGO })).toBe('15:05:42 CST');
    expect(warned).toHaveBeenCalledTimes(1);

    warned.mockRestore();
  });
});
