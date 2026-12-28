import type { TimeDisplaySettings } from '~/utils/time-display';
import { formatTime, type TimeFormatCallOptions, type TimeFormatSettings } from '~/utils/time-format';

export function headerClockMode(width: number): 'full' | 'no-seconds' | 'hidden' {
  if (!Number.isFinite(width) || width <= 0) {
    return 'hidden';
  }

  if (width >= 720) {
    return 'full';
  }

  if (width >= 560) {
    return 'no-seconds';
  }

  return 'hidden';
}

export function formatHeaderUtc(ms: number, withSeconds: boolean): string {
  return new Date(ms).toISOString().slice(11, withSeconds ? 19 : 16);
}

export function headerUtcDatetime(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

export function headerUtcAriaLabel(ms: number, withSeconds: boolean): string {
  return `UTC time ${formatHeaderUtc(ms, withSeconds)}`;
}

function utcTooltipDate(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatToParts(new Date(ms));

  function piece(type: Intl.DateTimeFormatPartTypes): string {
    return parts.find((entry) => entry.type === type)?.value ?? '';
  }

  return `${piece('weekday')} ${piece('month')} ${piece('day')}, ${piece('year')}`;
}

export function headerUtcTooltip(
  ms: number,
  settings: TimeFormatSettings,
  options: TimeFormatCallOptions = {},
): string {
  const localSettings: Pick<TimeDisplaySettings, 'zone' | 'clock'> = { ...settings, zone: 'local' };
  const localTail = formatTime(ms, localSettings, { ...options, seconds: false });

  return `${utcTooltipDate(ms)} · ${formatHeaderUtc(ms, true)} UTC · ${localTail}`;
}