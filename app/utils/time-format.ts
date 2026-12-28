import type { TimeDisplaySettings } from '~/utils/time-display';

export type TimeFormatSettings = Pick<TimeDisplaySettings, 'zone' | 'clock'>;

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

function formatToParts(date: Date, settings: TimeFormatSettings, options: TimeFormatCallOptions, withTime: boolean) {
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

function clockLabel(parts: Intl.DateTimeFormatPart[], settings: TimeFormatSettings, seconds: boolean): string {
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
  settings: TimeFormatSettings,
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

export function formatDate(input: TimeInput, settings: TimeFormatSettings, options: TimeFormatCallOptions = {}): string {
  const date = parseTimeInstant(input);

  return date ? formatParts(date, settings, options, 'date') : rawInput(input);
}

export function formatTime(input: TimeInput, settings: TimeFormatSettings, options: TimeFormatCallOptions = {}): string {
  const date = parseTimeInstant(input);

  return date ? formatParts(date, settings, options, 'time') : rawInput(input);
}

export function formatDateTime(
  input: TimeInput,
  settings: TimeFormatSettings,
  options: TimeFormatCallOptions = {},
): string {
  const date = parseTimeInstant(input);

  return date ? formatParts(date, settings, options, 'datetime') : rawInput(input);
}

export function zoneLabel(settings: TimeFormatSettings, options: TimeFormatCallOptions = {}, at: TimeInput = Date.now()): string {
  const date = parseTimeInstant(at);

  if (!date) {
    return settings.zone === 'utc' ? 'UTC' : '';
  }

  const parts = formatToParts(date, settings, options, true);

  return part(parts, 'timeZoneName') || (settings.zone === 'utc' ? 'UTC' : '');
}

export function tooltip(input: TimeInput, settings: TimeFormatSettings, options: TimeFormatCallOptions = {}): string {
  const other: TimeFormatSettings = {
    zone: settings.zone === 'utc' ? 'local' : 'utc',
    clock: settings.clock,
  };

  return formatDateTime(input, other, { ...options, seconds: true });
}

/** Reset the one-shot naive ISO warning (unit tests). */
export function resetNaiveIsoWarningForTests(): void {
  loggedNaiveIso = false;
}
