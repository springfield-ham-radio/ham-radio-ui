import { describe, expect, it } from 'vitest';
import {
  defaultWhatsNewSettings,
  parseWhatsNewSettings,
  serializeWhatsNewSettings,
} from '../../app/utils/whats-new-settings.ts';

describe('whats new settings', () => {
  it('should default to an empty settings object', () => {
    expect(defaultWhatsNewSettings()).toEqual({
      lastSeenVersion: undefined,
    });
  });

  it('should fall back to defaults when storage is empty or invalid', () => {
    expect(parseWhatsNewSettings(null)).toEqual(defaultWhatsNewSettings());
    expect(parseWhatsNewSettings('')).toEqual(defaultWhatsNewSettings());
    expect(parseWhatsNewSettings('{')).toEqual(defaultWhatsNewSettings());
    expect(parseWhatsNewSettings('[]')).toEqual(defaultWhatsNewSettings());
  });

  it('should parse stored settings and ignore unknown fields', () => {
    const parsed = parseWhatsNewSettings(
      JSON.stringify({
        lastSeenVersion: '3.33.1',
        extra: true,
      }),
    );

    expect(parsed).toEqual({
      lastSeenVersion: '3.33.1',
    });
  });

  it('should round-trip settings through serialize and parse', () => {
    const settings = {
      lastSeenVersion: '3.34.0',
    };

    expect(parseWhatsNewSettings(serializeWhatsNewSettings(settings))).toEqual(settings);
  });
});