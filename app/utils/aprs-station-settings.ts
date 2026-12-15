export const APRS_STATION_SETTINGS_KEY = 'hbench.aprs.stations';

export interface AprsStationSettings {
  expireEnabled: boolean;
  expireDays: number;
}

export const APRS_STATION_DEFAULT_SETTINGS: AprsStationSettings = {
  expireEnabled: true,
  expireDays: 15,
};

export interface AprsStationSettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const EXPIRE_DAYS_PATTERN = /^\d+$/;

/** Whole days 1–365. Invalid input is rejected by callers. */
export function normalizeAprsStationExpireDays(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 365) {
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();

    if (!EXPIRE_DAYS_PATTERN.test(trimmed)) {
      return undefined;
    }

    const parsed = Number(trimmed);

    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 365) {
      return parsed;
    }
  }

  return undefined;
}

export function normalizeAprsStationSettings(value: unknown): AprsStationSettings {
  const raw = value && typeof value === 'object' ? value as Partial<AprsStationSettings> : {};
  const expireDays = normalizeAprsStationExpireDays(raw.expireDays) ?? APRS_STATION_DEFAULT_SETTINGS.expireDays;

  return {
    expireEnabled: raw.expireEnabled !== false,
    expireDays,
  };
}

export function readAprsStationSettings(storage: AprsStationSettingsStorage): AprsStationSettings {
  try {
    const text = storage.getItem(APRS_STATION_SETTINGS_KEY);

    if (!text) {
      return { ...APRS_STATION_DEFAULT_SETTINGS };
    }

    return normalizeAprsStationSettings(JSON.parse(text));
  } catch {
    return { ...APRS_STATION_DEFAULT_SETTINGS };
  }
}

export function writeAprsStationSettings(storage: AprsStationSettingsStorage, settings: AprsStationSettings): void {
  storage.setItem(APRS_STATION_SETTINGS_KEY, JSON.stringify(normalizeAprsStationSettings(settings)));
}
