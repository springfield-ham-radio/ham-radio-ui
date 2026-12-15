import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIME_DISPLAY_SETTINGS,
  parseTimeDisplayClock,
  parseTimeDisplaySettings,
  parseTimeDisplayZone,
  serializeTimeDisplaySettings,
} from '../../app/utils/time-display.ts';

describe('time display preference', () => {
  it('should default to local and 24-hour', () => {
    expect(DEFAULT_TIME_DISPLAY_SETTINGS).toEqual({ zone: 'local', clock: '24h' });
    expect(parseTimeDisplayZone(undefined)).toBe('local');
    expect(parseTimeDisplayClock(undefined)).toBe('24h');
    expect(parseTimeDisplaySettings(null)).toEqual({ zone: 'local', clock: '24h' });
    expect(parseTimeDisplaySettings('')).toEqual({ zone: 'local', clock: '24h' });
    expect(parseTimeDisplaySettings('{')).toEqual({ zone: 'local', clock: '24h' });
    expect(parseTimeDisplaySettings('[]')).toEqual({ zone: 'local', clock: '24h' });
  });

  it('should parse zone and clock independently', () => {
    expect(parseTimeDisplaySettings(JSON.stringify({ zone: 'utc', clock: '12h' }))).toEqual({
      zone: 'utc',
      clock: '12h',
    });
    expect(parseTimeDisplaySettings(JSON.stringify({ zone: 'mars', clock: '12h' }))).toEqual({
      zone: 'local',
      clock: '12h',
    });
    expect(parseTimeDisplaySettings(JSON.stringify({ zone: 'utc', clock: 'am/pm' }))).toEqual({
      zone: 'utc',
      clock: '24h',
    });
  });

  it('should round-trip stored settings', () => {
    const stored = serializeTimeDisplaySettings({ zone: 'utc', clock: '12h' });

    expect(parseTimeDisplaySettings(stored)).toEqual({ zone: 'utc', clock: '12h' });
  });
});