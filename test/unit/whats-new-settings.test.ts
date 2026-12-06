// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  WHATS_NEW_STORAGE_KEY,
  defaultWhatsNewSettings,
  parseWhatsNewSettings,
  readWhatsNewSettings,
  serializeWhatsNewSettings,
  writeWhatsNewSettings,
} from '../../app/utils/whats-new-settings.ts';

describe('whats new settings', () => {
  afterEach(() => {
    localStorage.clear();
  });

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
    expect(parseWhatsNewSettings(JSON.stringify({ lastSeenVersion: 42 }))).toEqual(defaultWhatsNewSettings());
    expect(parseWhatsNewSettings(JSON.stringify({ lastSeenVersion: 'not-semver' }))).toEqual(
      defaultWhatsNewSettings(),
    );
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

  it('should read and write settings from localStorage', () => {
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, '{not-json');

    expect(parseWhatsNewSettings(localStorage.getItem(WHATS_NEW_STORAGE_KEY))).toEqual(defaultWhatsNewSettings());

    writeWhatsNewSettings({ lastSeenVersion: '3.32.0' });

    expect(localStorage.getItem(WHATS_NEW_STORAGE_KEY)).toBe(
      serializeWhatsNewSettings({ lastSeenVersion: '3.32.0' }),
    );
    expect(parseWhatsNewSettings(localStorage.getItem(WHATS_NEW_STORAGE_KEY))).toEqual({
      lastSeenVersion: '3.32.0',
    });

    localStorage.clear();
    writeWhatsNewSettings({ lastSeenVersion: '3.32.0' });
    expect(readWhatsNewSettings()).toEqual({ lastSeenVersion: '3.32.0' });
  });
});
