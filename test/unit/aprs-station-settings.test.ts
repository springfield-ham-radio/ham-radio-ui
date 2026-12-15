import { describe, expect, it } from 'vitest';
import {
  APRS_STATION_DEFAULT_SETTINGS,
  APRS_STATION_SETTINGS_KEY,
  normalizeAprsStationExpireDays,
  normalizeAprsStationSettings,
  readAprsStationSettings,
  writeAprsStationSettings,
} from '~/utils/aprs-station-settings';

describe('APRS station settings', () => {
  it('defaults to expiry on and 15 days', () => {
    expect(APRS_STATION_DEFAULT_SETTINGS).toEqual({ expireEnabled: true, expireDays: 15 });
    expect(normalizeAprsStationSettings({})).toEqual(APRS_STATION_DEFAULT_SETTINGS);
  });

  it('rejects invalid day values', () => {
    expect(normalizeAprsStationExpireDays(0)).toBeUndefined();
    expect(normalizeAprsStationExpireDays('')).toBeUndefined();
    expect(normalizeAprsStationExpireDays(2.5)).toBeUndefined();
    expect(normalizeAprsStationExpireDays('1e1')).toBeUndefined();
    expect(normalizeAprsStationExpireDays('0x10')).toBeUndefined();
    expect(normalizeAprsStationExpireDays(366)).toBeUndefined();
    expect(normalizeAprsStationExpireDays(30)).toBe(30);
  });

  it('reads and writes localStorage JSON', () => {
    const storage = new Map<string, string>();

    writeAprsStationSettings(
      {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => {
          storage.set(key, value);
        },
      },
      { expireEnabled: false, expireDays: 42 },
    );

    expect(storage.get(APRS_STATION_SETTINGS_KEY)).toContain('"expireEnabled":false');
    expect(readAprsStationSettings({
      getItem: (key) => storage.get(key) ?? null,
      setItem: () => {},
    })).toEqual({ expireEnabled: false, expireDays: 42 });
  });
});
