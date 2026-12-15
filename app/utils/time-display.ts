export type TimeDisplayZone = 'local' | 'utc';
export type TimeDisplayClock = '24h' | '12h';

export interface TimeDisplaySettings {
  zone: TimeDisplayZone;
  clock: TimeDisplayClock;
}

export const TIME_DISPLAY_STORAGE_KEY = 'ham-radio-time-display';

export const DEFAULT_TIME_DISPLAY_SETTINGS: TimeDisplaySettings = {
  zone: 'local',
  clock: '24h',
};

export function parseTimeDisplayZone(value: unknown): TimeDisplayZone {
  if (value === 'local' || value === 'utc') {
    return value;
  }

  return DEFAULT_TIME_DISPLAY_SETTINGS.zone;
}

export function parseTimeDisplayClock(value: unknown): TimeDisplayClock {
  if (value === '24h' || value === '12h') {
    return value;
  }

  return DEFAULT_TIME_DISPLAY_SETTINGS.clock;
}

export function parseTimeDisplaySettings(raw: string | null): TimeDisplaySettings {
  if (!raw) {
    return { ...DEFAULT_TIME_DISPLAY_SETTINGS };
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as { zone?: unknown; clock?: unknown };

      return {
        zone: parseTimeDisplayZone(record.zone),
        clock: parseTimeDisplayClock(record.clock),
      };
    }
  } catch {
    return { ...DEFAULT_TIME_DISPLAY_SETTINGS };
  }

  return { ...DEFAULT_TIME_DISPLAY_SETTINGS };
}

export function serializeTimeDisplaySettings(settings: TimeDisplaySettings): string {
  return JSON.stringify({
    zone: parseTimeDisplayZone(settings.zone),
    clock: parseTimeDisplayClock(settings.clock),
  });
}

export function readTimeDisplaySettings(): TimeDisplaySettings {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_TIME_DISPLAY_SETTINGS };
  }

  try {
    return parseTimeDisplaySettings(localStorage.getItem(TIME_DISPLAY_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_TIME_DISPLAY_SETTINGS };
  }
}

export function writeTimeDisplaySettings(settings: TimeDisplaySettings): void {
  if (typeof localStorage === 'undefined') {
    return;
  }

  localStorage.setItem(TIME_DISPLAY_STORAGE_KEY, serializeTimeDisplaySettings(settings));
}
