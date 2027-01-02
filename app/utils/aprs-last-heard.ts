import {
  APRS_LAST_HEARD_DEFAULT_MS,
  APRS_LAST_HEARD_MAX_MS,
  APRS_LAST_HEARD_MIN_MS,
  type AprsLastHeardMs,
} from '~/utils/aprs-type-filter';
import { APRS_STATION_STALE_MS } from '~/utils/aprs-heard';

export const APRS_LAST_HEARD_PRESET_MS = {
  hour: 3_600_000,
  sixHours: 21_600_000,
  day: APRS_LAST_HEARD_DEFAULT_MS,
} as const;

export function aprsLastHeardMatchesPreset(ms: AprsLastHeardMs, presetMs: number): boolean {
  return ms !== null && ms === presetMs;
}

export function formatAprsLastHeardDuration(ms: number): string {
  if (ms % (24 * 60 * 60 * 1000) === 0) {
    const days = ms / (24 * 60 * 60 * 1000);
    return days === 1 ? '1 day' : `${days} days`;
  }

  if (ms % (60 * 60 * 1000) === 0) {
    const hours = ms / (60 * 60 * 1000);
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }

  const minutes = Math.round(ms / 60_000);
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

export function aprsLastHeardMenuButtonLabel(lastHeardMs: AprsLastHeardMs): string {
  if (lastHeardMs === null) {
    return 'Last heard: Any time';
  }

  if (aprsLastHeardMatchesPreset(lastHeardMs, APRS_LAST_HEARD_PRESET_MS.hour)) {
    return 'Last heard: 1 hour';
  }

  if (aprsLastHeardMatchesPreset(lastHeardMs, APRS_LAST_HEARD_PRESET_MS.sixHours)) {
    return 'Last heard: 6 hours';
  }

  if (aprsLastHeardMatchesPreset(lastHeardMs, APRS_LAST_HEARD_PRESET_MS.day)) {
    return 'Last heard: 24 hours';
  }

  return 'Last heard: Custom';
}

export type AprsLastHeardCustomUnit = 'min' | 'h' | 'd';

export function parseAprsLastHeardCustomValue(
  amountText: string,
  unit: AprsLastHeardCustomUnit,
): { ok: true; ms: number } | { ok: false; message: string } {
  const trimmed = amountText.trim();

  if (!trimmed || !/^\d+$/.test(trimmed)) {
    return { ok: false, message: 'Enter a whole number.' };
  }

  const amount = Number(trimmed);

  if (amount < 1) {
    return { ok: false, message: 'Minimum is 1 minute.' };
  }

  const factor = unit === 'min' ? 60_000 : unit === 'h' ? 3_600_000 : 24 * 3_600_000;
  const ms = amount * factor;

  if (ms < APRS_LAST_HEARD_MIN_MS) {
    return { ok: false, message: 'Minimum is 1 minute.' };
  }

  if (ms > APRS_LAST_HEARD_MAX_MS) {
    return { ok: false, message: 'Maximum is 365 days.' };
  }

  return { ok: true, ms };
}

export function aprsLastHeardPresetFadeNote(presetMs: number): string {
  if (presetMs === APRS_STATION_STALE_MS) {
    return ' · fade starts';
  }

  return '';
}