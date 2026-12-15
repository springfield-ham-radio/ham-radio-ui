import type { TimeDisplaySettings } from '~/utils/time-display';

export type TimeInput = string | number | Date;

export interface TimeFormatCallOptions {
  seconds?: boolean;
  /** Fixed zone for Local mode (tests). Undefined uses the system zone. */
  timeZone?: string;
}

let loggedNaiveIso = false;

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((entry) => entry.type === type)?.value ?? '';
}

export function parseTimeInstant(input: TimeInput): Date | undefined {
  if (input instanceof Date || typeof input === 'number') {
    const date = new Date(input);

    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  const text = input.trim();

  if (text.length === 0) {
    return undefined;
  }

  if (!/[zZ]|[+-]\d{2}:?\d{2}$/u.test(text)) {
    const normalized = `${text.replace(' ', 'T')}Z`;
    const date = new Date(normalized);

    if (Number.isNaN(date.getTime())) {
      return undefined;
    }

    if (!loggedNaiveIso) {
      loggedNaiveIso = true;
      console.warn('Time value without a zone was treated as UTC:', text);
    }

    return date;
  }

  const date = new Date(text);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

function rawInput(input: TimeInput): string {
  return String(input);
}

function formatToParts(date: Date, settings: TimeDisplaySettings, options: TimeFormatCallOptions, withTime: boolean) {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: withTime ? (settings.clock === '24h' ? '2-digit' : 'numeric') : undefined,
    minute: withTime ? '2-digit' : undefined,
    second: withTime && options.seconds ? '2-digit' : undefined,
    timeZoneName: withTime ? 'short' : undefined,
    timeZone: settings.zone === 'utc' ? 'UTC' : options.timeZone,
    hourCycle: settings.clock === '24h' ? 'h23' : 'h12',
  }).formatToParts(date);
}

function isoDate(parts: Intl.DateTimeFormatPart[]): string {
  return [part(parts, 'year'), part(parts, 'month'), part(parts, 'day')].join('-');
}

function clockLabel(parts: Intl.DateTimeFormatPart[], settings: TimeDisplaySettings, seconds: boolean): string {
  const hour = part(parts, 'hour');
  const minute = part(parts, 'minute');
  const second = part(parts, 'second');
  const zone = part(parts, 'timeZoneName');
  const dayPeriod = part(parts, 'dayPeriod');

  if (settings.clock === '24h') {
    return [seconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`, zone].join(' ');
  }

  const time = seconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
  return [time, dayPeriod, zone].filter((segment) => segment.length > 0).join(' ');
}

function formatParts(
  date: Date,
  settings: TimeDisplaySettings,
  options: TimeFormatCallOptions,
  scope: 'date' | 'time' | 'datetime',
): string {
  const withTime = scope !== 'date';
  const parts = formatToParts(date, settings, options, withTime);

  if (scope === 'date') {
    return isoDate(parts);
  }

  const clock = clockLabel(parts, settings, options.seconds === true);

  return scope === 'time' ? clock : `${isoDate(parts)} ${clock}`;
}

export function formatDate(input: TimeInput, settings: TimeDisplaySettings, options: TimeFormatCallOptions = {}): string {
  const date = parseTimeInstant(input);

  return date ? formatParts(date, settings, options, 'date') : rawInput(input);
}

export function formatTime(input: TimeInput, settings: TimeDisplaySettings, options: TimeFormatCallOptions = {}): string {
  const date = parseTimeInstant(input);

  return date ? formatParts(date, settings, options, 'time') : rawInput(input);
}

export function formatDateTime(
  input: TimeInput,
  settings: TimeDisplaySettings,
  options: TimeFormatCallOptions = {},
): string {
  const date = parseTimeInstant(input);

  return date ? formatParts(date, settings, options, 'datetime') : rawInput(input);
}

export interface WallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function readWallClockInZone(date: Date, timeZone: string): WallClockParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const value = (type: Intl.DateTimeFormatPartTypes): number => Number(part(parts, type));

  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
    second: value('second'),
  };
}

/** Interpret wall-clock fields in an IANA zone and return the corresponding instant. */
export function instantFromWallClockInZone(clock: WallClockParts, timeZone: string): Date {
  let utcMs = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const shown = readWallClockInZone(new Date(utcMs), timeZone);
    const wanted = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second);
    const actual = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second);
    utcMs += wanted - actual;
  }

  return new Date(utcMs);
}

export function zoneLabel(settings: TimeDisplaySettings, options: TimeFormatCallOptions = {}, at: TimeInput = Date.now()): string {
  const date = parseTimeInstant(at);

  if (!date) {
    return settings.zone === 'utc' ? 'UTC' : '';
  }

  const parts = formatToParts(date, settings, options, true);

  return part(parts, 'timeZoneName') || (settings.zone === 'utc' ? 'UTC' : '');
}

export function tooltip(input: TimeInput, settings: TimeDisplaySettings, options: TimeFormatCallOptions = {}): string {
  const other: TimeDisplaySettings = {
    zone: settings.zone === 'utc' ? 'local' : 'utc',
    clock: settings.clock,
  };

  return formatDateTime(input, other, { ...options, seconds: true });
}

/** Reset the one-shot naive ISO warning (unit tests). */
export function resetNaiveIsoWarningForTests(): void {
  loggedNaiveIso = false;
}
