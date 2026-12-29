import { describe, expect, it } from 'vitest';
import {
  formatHeaderUtc,
  headerClockMode,
  headerUtcAriaLabel,
  headerUtcDatetime,
  headerUtcTooltip,
} from '../../app/utils/header-utc-clock.ts';

const CHICAGO = 'America/Chicago';
const sampleMs = Date.UTC(2026, 11, 28, 16, 44, 12, 300);

describe('header UTC clock helpers', () => {
  it('should pick responsive header clock modes', () => {
    expect(headerClockMode(0)).toBe('hidden');
    expect(headerClockMode(-1)).toBe('hidden');
    expect(headerClockMode(Number.NaN)).toBe('hidden');
    expect(headerClockMode(559)).toBe('hidden');
    expect(headerClockMode(560)).toBe('no-seconds');
    expect(headerClockMode(719)).toBe('no-seconds');
    expect(headerClockMode(720)).toBe('full');
    expect(headerClockMode(1200)).toBe('full');
  });

  it('should format UTC readout and datetime without milliseconds', () => {
    expect(formatHeaderUtc(sampleMs, false)).toBe('16:44');
    expect(formatHeaderUtc(sampleMs, true)).toBe('16:44:12');
    expect(formatHeaderUtc(Date.UTC(2026, 0, 1, 0, 0, 0), false)).toBe('00:00');
    expect(headerUtcDatetime(sampleMs)).toBe('2026-12-28T16:44:12Z');
    expect(headerUtcAriaLabel(sampleMs, true)).toBe('UTC time 16:44:12');
  });

  it('should build tooltip with UTC date, UTC seconds, and local tail from Times settings', () => {
    const ms = Date.UTC(2026, 11, 28, 16, 44, 12);
    const twelve = { zone: 'utc' as const, clock: '12h' as const };

    expect(headerUtcTooltip(ms, twelve, { timeZone: CHICAGO })).toMatch(
      /^Mon Dec 28, 2026 · 16:44:12 UTC · /,
    );
    expect(headerUtcTooltip(ms, twelve, { timeZone: CHICAGO })).toBe(
      'Mon Dec 28, 2026 · 16:44:12 UTC · 10:44 AM CST',
    );

    const twentyFour = { zone: 'local' as const, clock: '24h' as const };
    expect(headerUtcTooltip(ms, twentyFour, { timeZone: CHICAGO })).toBe(
      'Mon Dec 28, 2026 · 16:44:12 UTC · 10:44 CST',
    );
  });
});