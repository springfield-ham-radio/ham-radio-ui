import type { TimeDisplayClock, TimeDisplaySettings } from '~/utils/time-display';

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

function resolveIntlTimeZone(settings: TimeDisplaySettings, timeZone?: string): string | undefined {
  if (settings.zone === 'utc') {
    return 'UTC';
  }

  return timeZone;
}

export function parseTimeInstant(input: TimeInput): Date | undefined {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? undefined : input;
  }

  if (typeof input === 'number') {
    const date = new Date(input);

    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  const text = input.trim();

  if (text.length === 0) {
    return undefined;
  }

  if (!/[zZ]|[+-]\d{2}:?\d{2}$/u.test(text)) {
    if (!loggedNaiveIso) {
      loggedNaiveIso = true;
      console.warn('Time value without a zone was treated as UTC:', text);
    }

    const normalized = text.includes('T') ? `${text}Z` : text;
    const date = new Date(normalized);

    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  const date = new Date(text);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

function rawInput(input: TimeInput): string {
  if (input instanceof Date) {
    return input.toISOString();
  }

  return String(input);
}

function formatter(
  settings: TimeDisplaySettings,
  options: TimeFormatCallOptions,
  fields: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const hourCycle: TimeDisplayClock = settings.clock;

  return new Intl.DateTimeFormat('en-US', {
    ...fields,
    timeZone: resolveIntlTimeZone(settings, options.timeZone),
    hourCycle: hourCycle === '24h' ? 'h23' : 'h12',
  });
}

function isoDate(parts: Intl.DateTimeFormatPart[]): string {
  const year = part(parts, 'year');
  const month = part(parts, 'month');
  const day = part(parts, 'day');

  return `${year}-${month}-${day}`;
}

function twelveHour(parts: Intl.DateTimeFormatPart[]): string {
  const hour = part(parts, 'hour').replace(/^0+/, '') || '0';
  const minute = part(parts, 'minute');
  const second = part(parts, 'second');
  const dayPeriod = part(parts, 'dayPeriod');

  return { hour, minute, second, dayPeriod };
}

function clockBody(parts: Intl.DateTimeFormatPart[], settings: TimeDisplaySettings, seconds: boolean): string {
  const minute = part(parts, 'minute');
  const zone = part(parts, 'timeZoneName');

  if (settings.clock === '24h') {
    const hour = part(parts, 'hour');

    if (seconds) {
      const second = part(parts, 'second');

      return `${hour}:${minute}:${second} ${zone}`;
    }

    return `${hour}:${minute} ${zone}`;
  }

  const { hour, second, dayPeriod } = twelveHour(parts);

  if (seconds) {
    return `${hour}:${minute}:${second} ${dayPeriod} ${zone}`;
  }

  return `${hour}:${minute} ${dayPeriod} ${zone}`;
}

function formatParts(
  date: Date,
  settings: TimeDisplaySettings,
  options: TimeFormatCallOptions,
  scope: 'date' | 'time' | 'datetime',
): string {
  const base: Intl.DateTimeFormatOptions
    = scope === 'date'
      ? { year: 'numeric', month: '2-digit', day: '2-digit' }
      : {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: settings.clock === '24h' ? '2-digit' : 'numeric',
          minute: '2-digit',
          second: options.seconds ? '2-digit' : undefined,
          timeZoneName: 'short',
        };

  const parts = formatter(settings, options, base).formatToParts(date);

  if (scope === 'date') {
    return isoDate(parts);
  }

  if (scope === 'time') {
    return clockBody(parts, settings, options.seconds === true);
  }

  return `${isoDate(parts)} ${clockBody(parts, settings, options.seconds === true)}`;
}

export function formatDate(input: TimeInput, settings: TimeDisplaySettings, options: TimeFormatCallOptions = {}): string {
  const date = parseTimeInstant(input);

  if (!date) {
    return rawInput(input);
  }

  return formatParts(date, settings, options, 'date');
}

export function formatTime(input: TimeInput, settings: TimeDisplaySettings, options: TimeFormatCallOptions = {}): string {
  const date = parseTimeInstant(input);

  if (!date) {
    return rawInput(input);
  }

  return formatParts(date, settings, { ...options, seconds: options.seconds ?? false }, 'time');
}

export function formatDateTime(
  input: TimeInput,
  settings: TimeDisplaySettings,
  options: TimeFormatCallOptions = {},
): string {
  const date = parseTimeInstant(input);

  if (!date) {
    return rawInput(input);
  }

  return formatParts(date, settings, { ...options, seconds: options.seconds ?? false }, 'datetime');
}

export function zoneLabel(settings: TimeDisplaySettings, options: TimeFormatCallOptions = {}, at: TimeInput = Date.now()): string {
  const date = parseTimeInstant(at);

  if (!date) {
    return settings.zone === 'utc' ? 'UTC' : '';
  }

  const parts = formatter(settings, options, {
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).formatToParts(date);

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