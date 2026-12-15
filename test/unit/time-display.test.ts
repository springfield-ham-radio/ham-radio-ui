// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTimeDisplay } from '../../app/composables/useTimeDisplay.ts';
import {
  DEFAULT_TIME_DISPLAY_SETTINGS,
  parseTimeDisplayClock,
  parseTimeDisplaySettings,
  parseTimeDisplayZone,
  readTimeDisplaySettings,
  serializeTimeDisplaySettings,
  TIME_DISPLAY_STORAGE_KEY,
  writeTimeDisplaySettings,
} from '../../app/utils/time-display.ts';

const stateStore = new Map<string, ReturnType<typeof ref>>();

describe('time display preference', () => {
  beforeEach(() => {
    localStorage.clear();
    stateStore.clear();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (!stateStore.has(key)) {
        stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
      }

      return stateStore.get(key)!;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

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

  it('should read and write localStorage and keep the other field when one setter runs', () => {
    writeTimeDisplaySettings({ zone: 'local', clock: '24h' });
    expect(localStorage.getItem(TIME_DISPLAY_STORAGE_KEY)).toBe(JSON.stringify({ zone: 'local', clock: '24h' }));
    expect(readTimeDisplaySettings()).toEqual({ zone: 'local', clock: '24h' });

    const { setClock, settings } = useTimeDisplay();
    setClock('12h');
    expect(settings.value).toEqual({ zone: 'local', clock: '12h' });
    expect(readTimeDisplaySettings()).toEqual({ zone: 'local', clock: '12h' });

    const { setZone } = useTimeDisplay();
    setZone('utc');
    expect(readTimeDisplaySettings()).toEqual({ zone: 'utc', clock: '12h' });
  });
});
