// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTimeDisplay } from '../../app/composables/useTimeDisplay.ts';
import {
  DEFAULT_TIME_DISPLAY_SETTINGS,
  parseTimeDisplayClock,
  parseTimeDisplayFlag,
  parseTimeDisplaySettings,
  parseTimeDisplayZone,
  readTimeDisplaySettings,
  serializeTimeDisplaySettings,
  TIME_DISPLAY_CHANGED_EVENT,
  TIME_DISPLAY_STORAGE_KEY,
  writeTimeDisplaySettings,
} from '../../app/utils/time-display.ts';

const emitMock = vi.fn(() => Promise.resolve());

vi.mock('@tauri-apps/api/event', () => ({
  emit: (...args: unknown[]) => emitMock(...args),
  listen: vi.fn(() => Promise.resolve(() => undefined)),
}));

const stateStore = new Map<string, ReturnType<typeof ref>>();

describe('time display preference', () => {
  beforeEach(() => {
    localStorage.clear();
    stateStore.clear();
    emitMock.mockClear();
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

  it('should default to local, 24-hour, and header clock off', () => {
    expect(DEFAULT_TIME_DISPLAY_SETTINGS).toEqual({
      zone: 'local',
      clock: '24h',
      headerClock: false,
      headerClockSeconds: false,
    });
    expect(parseTimeDisplayZone(undefined)).toBe('local');
    expect(parseTimeDisplayClock(undefined)).toBe('24h');
    expect(parseTimeDisplayFlag(undefined)).toBe(false);
    expect(parseTimeDisplayFlag('true')).toBe(false);
    expect(parseTimeDisplayFlag(1)).toBe(false);
    expect(parseTimeDisplayFlag(null)).toBe(false);
    expect(parseTimeDisplayFlag(true)).toBe(true);
    expect(parseTimeDisplaySettings(null)).toEqual(DEFAULT_TIME_DISPLAY_SETTINGS);
    expect(parseTimeDisplaySettings('')).toEqual(DEFAULT_TIME_DISPLAY_SETTINGS);
    expect(parseTimeDisplaySettings('{')).toEqual(DEFAULT_TIME_DISPLAY_SETTINGS);
    expect(parseTimeDisplaySettings('[]')).toEqual(DEFAULT_TIME_DISPLAY_SETTINGS);
  });

  it('should coerce header flags strictly', () => {
    expect(
      parseTimeDisplaySettings(
        JSON.stringify({ zone: 'local', clock: '24h', headerClock: 'true', headerClockSeconds: 1 }),
      ),
    ).toEqual({
      zone: 'local',
      clock: '24h',
      headerClock: false,
      headerClockSeconds: false,
    });
    expect(
      parseTimeDisplaySettings(JSON.stringify({ zone: 'local', clock: '24h', headerClock: true, headerClockSeconds: true })),
    ).toEqual({
      zone: 'local',
      clock: '24h',
      headerClock: true,
      headerClockSeconds: true,
    });
  });

  it('should parse zone and clock independently', () => {
    expect(parseTimeDisplaySettings(JSON.stringify({ zone: 'utc', clock: '12h' }))).toEqual({
      zone: 'utc',
      clock: '12h',
      headerClock: false,
      headerClockSeconds: false,
    });
    expect(parseTimeDisplaySettings(JSON.stringify({ zone: 'mars', clock: '12h' }))).toEqual({
      zone: 'local',
      clock: '12h',
      headerClock: false,
      headerClockSeconds: false,
    });
    expect(parseTimeDisplaySettings(JSON.stringify({ zone: 'utc', clock: 'am/pm' }))).toEqual({
      zone: 'utc',
      clock: '24h',
      headerClock: false,
      headerClockSeconds: false,
    });
  });

  it('should round-trip stored settings with all four fields', () => {
    const stored = serializeTimeDisplaySettings({
      zone: 'utc',
      clock: '12h',
      headerClock: true,
      headerClockSeconds: true,
    });

    expect(stored).toBe(
      JSON.stringify({ zone: 'utc', clock: '12h', headerClock: true, headerClockSeconds: true }),
    );
    expect(parseTimeDisplaySettings(stored)).toEqual({
      zone: 'utc',
      clock: '12h',
      headerClock: true,
      headerClockSeconds: true,
    });
  });

  it('should read and write localStorage and keep unrelated fields when one setter runs', () => {
    writeTimeDisplaySettings({ zone: 'local', clock: '24h', headerClock: true, headerClockSeconds: true });
    expect(localStorage.getItem(TIME_DISPLAY_STORAGE_KEY)).toBe(
      JSON.stringify({ zone: 'local', clock: '24h', headerClock: true, headerClockSeconds: true }),
    );
    expect(readTimeDisplaySettings()).toEqual({
      zone: 'local',
      clock: '24h',
      headerClock: true,
      headerClockSeconds: true,
    });

    const { setClock, settings } = useTimeDisplay();
    setClock('12h');
    expect(settings.value).toEqual({
      zone: 'local',
      clock: '12h',
      headerClock: true,
      headerClockSeconds: true,
    });
    expect(readTimeDisplaySettings()).toEqual({
      zone: 'local',
      clock: '12h',
      headerClock: true,
      headerClockSeconds: true,
    });

    const { setZone } = useTimeDisplay();
    setZone('utc');
    expect(readTimeDisplaySettings()).toEqual({
      zone: 'utc',
      clock: '12h',
      headerClock: true,
      headerClockSeconds: true,
    });
  });

  it('should emit after writes and keep headerClockSeconds when header clock turns off', () => {
    const { setHeaderClock, setHeaderClockSeconds, settings } = useTimeDisplay();

    setHeaderClockSeconds(true);
    setHeaderClock(true);
    expect(emitMock).toHaveBeenCalledWith(TIME_DISPLAY_CHANGED_EVENT);
    emitMock.mockClear();

    setHeaderClock(false);
    expect(settings.value.headerClockSeconds).toBe(true);
    expect(readTimeDisplaySettings().headerClockSeconds).toBe(true);
    expect(emitMock).toHaveBeenCalledWith(TIME_DISPLAY_CHANGED_EVENT);
  });

  it('should apply stored settings without writing or emitting', () => {
    writeTimeDisplaySettings({
      zone: 'utc',
      clock: '12h',
      headerClock: true,
      headerClockSeconds: false,
    });
    emitMock.mockClear();

    const { applyStoredSettings, settings } = useTimeDisplay();
    settings.value = { zone: 'local', clock: '24h', headerClock: false, headerClockSeconds: false };

    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    applyStoredSettings();

    expect(settings.value).toEqual({
      zone: 'utc',
      clock: '12h',
      headerClock: true,
      headerClockSeconds: false,
    });
    expect(setItem).not.toHaveBeenCalled();
    expect(emitMock).not.toHaveBeenCalled();
    setItem.mockRestore();
  });
});