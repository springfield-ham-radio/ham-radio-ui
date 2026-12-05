import { describe, expect, it } from 'vitest';
import {
  defaultBetaDriverSettings,
  parseBetaDriverSettings,
  serializeBetaDriverSettings,
} from '../../app/utils/beta-driver-settings.ts';

describe('beta driver settings', () => {
  it('should default to disabled with no acknowledgement', () => {
    expect(defaultBetaDriverSettings()).toEqual({ enabled: false, acknowledgedAt: undefined });
    expect(parseBetaDriverSettings(null)).toEqual(defaultBetaDriverSettings());
  });

  it('should round-trip serialize and parse', () => {
    const settings = { enabled: true, acknowledgedAt: '2026-12-05T10:00:00.000Z' };
    expect(parseBetaDriverSettings(serializeBetaDriverSettings(settings))).toEqual(settings);
  });

  it('should treat malformed JSON as defaults', () => {
    expect(parseBetaDriverSettings('{')).toEqual(defaultBetaDriverSettings());
    expect(parseBetaDriverSettings('"enabled"')).toEqual(defaultBetaDriverSettings());
  });

  it('should only enable when enabled is literally true', () => {
    expect(parseBetaDriverSettings(JSON.stringify({ enabled: 'true' })).enabled).toBe(false);
    expect(parseBetaDriverSettings(JSON.stringify({ enabled: true, acknowledgedAt: 'x' })).acknowledgedAt).toBe('x');
  });
});
