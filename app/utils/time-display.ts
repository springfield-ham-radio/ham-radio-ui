export type TimeDisplayZone = 'local' | 'utc';
export type TimeDisplayClock = '24h' | '12h';

export interface TimeDisplaySettings {
  zone: TimeDisplayZone;
  clock: TimeDisplayClock;
  headerClock: boolean;
  headerClockSeconds: boolean;
}

export const TIME_DISPLAY_STORAGE_KEY = 'ham-radio-time-display';

export const TIME_DISPLAY_CHANGED_EVENT = 'time-display-changed';

export const DEFAULT_TIME_DISPLAY_SETTINGS: TimeDisplaySettings = {
  zone: 'local',
  clock: '24h',
  headerClock: false,
  headerClockSeconds: false,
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

export function parseTimeDisplayFlag(value: unknown): boolean {
  return value === true;
}

export function parseTimeDisplaySettings(raw: string | null): TimeDisplaySettings {
  if (!raw) {
    return { ...DEFAULT_TIME_DISPLAY_SETTINGS };
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as {
        zone?: unknown;
        clock?: unknown;
        headerClock?: unknown;
        headerClockSeconds?: unknown;
      };

      return {
        zone: parseTimeDisplayZone(record.zone),
        clock: parseTimeDisplayClock(record.clock),
        headerClock: parseTimeDisplayFlag(record.headerClock),
        headerClockSeconds: parseTimeDisplayFlag(record.headerClockSeconds),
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
    headerClock: settings.headerClock === true,
    headerClockSeconds: settings.headerClockSeconds === true,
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

export function writeTimeDisplaySettings(settings: TimeDisplaySettings): boolean {
  if (typeof localStorage === 'undefined') {
    return false;
  }

  try {
    localStorage.setItem(TIME_DISPLAY_STORAGE_KEY, serializeTimeDisplaySettings(settings));
    return true;
  } catch {
    return false;
  }
}