import { isValidLatitude, isValidLongitude } from '~/utils/maidenhead';
import { canonicalAx25Call, encodeAx25Ui, type Ax25Call } from '~/utils/aprs-ax25';

/** Experimental HamBench position-beacon tocall until an aprs-deviceid allocation exists. */
export const APRS_BEACON_TOCALL = 'APZHMB';

export const APRS_BEACON_COMMENT_MAX = 43;

/** APRS uncompressed position tail uses `/A=` plus six altitude digits (nine characters). */
export const APRS_BEACON_ALTITUDE_SUFFIX_CHARS = 9;

/** User comment length when altitude will be appended in the 43-character tail. */
export const APRS_BEACON_COMMENT_MAX_WITH_ALTITUDE = APRS_BEACON_COMMENT_MAX - APRS_BEACON_ALTITUDE_SUFFIX_CHARS;

export const APRS_BEACON_PATH_DEFAULT = 'WIDE1-1,WIDE2-1';

export const APRS_BEACON_INTERVAL_MIN = 10;

export const APRS_BEACON_INTERVAL_DEFAULT = 30;

export const APRS_BEACON_MAX_PATH_HOPS = 2;

export const APRS_BEACON_MAX_MESSAGES = 10;

export type AprsBeaconLocationSource = 'station' | 'custom';

export interface SavedRadioAprsBeacon {
  latitude: number;
  longitude: number;
  symbolTable: string;
  symbolCode: string;
  /** Legacy single comment; read on load only, never written again. */
  comment?: string;
  comments?: string[];
  altitudeFt?: number;
  path: string;
  intervalMinutes: number;
  locationSource?: AprsBeaconLocationSource;
}

export interface AprsBeaconSymbolOption {
  label: string;
  table: string;
  code: string;
}

export const APRS_BEACON_SYMBOLS: readonly AprsBeaconSymbolOption[] = [
  { label: 'Home', table: '/', code: '-' },
  { label: 'Car', table: '/', code: '>' },
  { label: 'Person', table: '/', code: '[' },
  { label: 'Radio', table: '\\', code: 'Y' },
  { label: 'RV', table: '/', code: 'R' },
  { label: 'Jeep', table: '/', code: 'j' },
  { label: 'Truck', table: '/', code: 'k' },
  { label: 'Small circle', table: '\\', code: 'o' },
  { label: 'Digipeater', table: '/', code: '#' },
  { label: 'PC user', table: '/', code: 'L' },
];

export function defaultSavedRadioAprsBeacon(): SavedRadioAprsBeacon {
  return {
    latitude: 0,
    longitude: 0,
    symbolTable: '/',
    symbolCode: '-',
    path: APRS_BEACON_PATH_DEFAULT,
    intervalMinutes: APRS_BEACON_INTERVAL_DEFAULT,
  };
}

export function clampBeaconIntervalMinutes(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(number)) {
    return APRS_BEACON_INTERVAL_DEFAULT;
  }

  return Math.min(24 * 60, Math.max(APRS_BEACON_INTERVAL_MIN, Math.round(number)));
}

export function parseSavedRadioAprsBeacon(value: unknown): SavedRadioAprsBeacon | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  const raw = value as Record<string, unknown>;
  const latitude = typeof raw.latitude === 'number' && Number.isFinite(raw.latitude) ? raw.latitude : undefined;
  const longitude = typeof raw.longitude === 'number' && Number.isFinite(raw.longitude) ? raw.longitude : undefined;

  if (latitude === undefined || longitude === undefined || !isValidLatitude(latitude) || !isValidLongitude(longitude)) {
    return undefined;
  }

  const symbolTable = typeof raw.symbolTable === 'string' && raw.symbolTable.length === 1 ? raw.symbolTable : '/';
  const symbolCode = typeof raw.symbolCode === 'string' && raw.symbolCode.length === 1 ? raw.symbolCode : '-';
  const altitudeFt = typeof raw.altitudeFt === 'number' && Number.isFinite(raw.altitudeFt) && raw.altitudeFt >= 0
    ? Math.round(raw.altitudeFt)
    : undefined;
  const comments = parseBeaconCommentsArray(raw, altitudeFt);
  const path = typeof raw.path === 'string' ? raw.path.trim() : APRS_BEACON_PATH_DEFAULT;

  const locationSource = raw.locationSource === 'station' ? ('station' as const) : undefined;

  return {
    latitude,
    longitude,
    symbolTable,
    symbolCode,
    ...(comments ? { comments } : {}),
    ...(altitudeFt !== undefined ? { altitudeFt } : {}),
    path,
    intervalMinutes: clampBeaconIntervalMinutes(raw.intervalMinutes),
    ...(locationSource ? { locationSource } : {}),
  };
}

function parseBeaconCommentsArray(raw: Record<string, unknown>, altitudeFt: number | undefined): string[] | undefined {
  const normalized: string[] = [];

  if (Array.isArray(raw.comments)) {
    for (const item of raw.comments) {
      if (typeof item !== 'string') {
        continue;
      }

      const trimmed = item.trim();

      if (trimmed.length === 0) {
        continue;
      }

      const text = normalizeBeaconComment(trimmed, altitudeFt);

      if (text.length === 0) {
        continue;
      }

      normalized.push(text);

      if (normalized.length >= APRS_BEACON_MAX_MESSAGES) {
        break;
      }
    }
  } else if (typeof raw.comment === 'string' && raw.comment.trim().length > 0) {
    const text = normalizeBeaconComment(raw.comment.trim(), altitudeFt);

    if (text.length > 0) {
      normalized.push(text);
    }
  }

  return normalized.length > 0 ? normalized : undefined;
}

/** Effective comment list from saved settings (includes legacy `comment`). */
export function beaconCommentsList(settings: SavedRadioAprsBeacon): string[] | undefined {
  if (settings.comments && settings.comments.length > 0) {
    return settings.comments;
  }

  if (settings.comment && settings.comment.trim().length > 0) {
    return [settings.comment.trim()];
  }

  return undefined;
}

export function pickBeaconMessage(
  comments: string[] | undefined,
  index: number,
): { comment?: string; position: number; total: number } {
  const n = comments?.length ?? 0;

  if (n === 0) {
    return { comment: undefined, position: 0, total: 0 };
  }

  const zeroBased = ((index % n) + n) % n;

  return {
    comment: comments![zeroBased],
    position: zeroBased + 1,
    total: n,
  };
}

export function normalizeBeaconCommentsList(
  comments: string[] | undefined,
  altitudeFt: number | undefined,
): string[] | undefined {
  if (!comments || comments.length === 0) {
    return undefined;
  }

  const normalized: string[] = [];

  for (const entry of comments) {
    const text = normalizeBeaconComment(entry, altitudeFt);

    if (text.length === 0) {
      continue;
    }

    normalized.push(text);

    if (normalized.length >= APRS_BEACON_MAX_MESSAGES) {
      break;
    }
  }

  return normalized.length > 0 ? normalized : undefined;
}

export function commentsFromMessageRows(rows: string[], altitudeFt: number | undefined): string[] | undefined {
  const trimmed = rows
    .map((row) => normalizeBeaconComment(row, altitudeFt))
    .filter((row) => row.length > 0);

  if (trimmed.length === 0) {
    return undefined;
  }

  return trimmed.slice(0, APRS_BEACON_MAX_MESSAGES);
}

function symbolCharValid(character: string): boolean {
  const code = character.charCodeAt(0);
  return code >= 0x21 && code <= 0x7e;
}

export function beaconSymbolError(table: string, code: string): string | undefined {
  if (table.length !== 1 || !symbolCharValid(table)) {
    return 'Choose a symbol table character';
  }

  if (code.length !== 1 || !symbolCharValid(code)) {
    return 'Choose a symbol code';
  }

  return undefined;
}

export function beaconCommentMaxLength(altitudeFt: number | undefined): number {
  return altitudeFt === undefined ? APRS_BEACON_COMMENT_MAX : APRS_BEACON_COMMENT_MAX_WITH_ALTITUDE;
}

export function beaconAltitudeSuffix(feet: number): string {
  return `/A=${String(Math.round(feet)).padStart(6, '0')}`;
}

export function beaconPositionTail(comment: string, altitudeFt: number | undefined): string {
  if (altitudeFt === undefined) {
    return comment;
  }

  const suffix = beaconAltitudeSuffix(altitudeFt);

  if (comment.length === 0) {
    return suffix;
  }

  const spaced = `${comment} ${suffix}`;

  if (spaced.length <= APRS_BEACON_COMMENT_MAX) {
    return spaced;
  }

  const compact = `${comment}${suffix}`;

  return compact;
}

export function beaconPositionTailLength(comment: string, altitudeFt: number | undefined): number {
  return beaconPositionTail(comment, altitudeFt).length;
}

/** Truncate stored or in-memory comment so the encoded tail fits the APRS limit. */
export function normalizeBeaconComment(comment: string, altitudeFt: number | undefined): string {
  const trimmed = comment.trim();

  if (trimmed.length === 0) {
    return '';
  }

  let text = trimmed.slice(0, beaconCommentMaxLength(altitudeFt));

  while (text.length > 0 && beaconPositionTailLength(text, altitudeFt) > APRS_BEACON_COMMENT_MAX) {
    text = text.slice(0, -1);
  }

  return text;
}

export function beaconCommentLengthHint(comment: string, altitudeFt: number | undefined): string {
  const max = beaconCommentMaxLength(altitudeFt);

  return `${comment.length}/${max}`;
}

/** Clamp live comment input to the APRS tail budget (untrimmed, for the form field). */
export function capBeaconCommentInput(text: string, altitudeFt: number | undefined): string {
  let capped = text;
  const hardMax = beaconCommentMaxLength(altitudeFt);

  if (capped.length > hardMax) {
    capped = capped.slice(0, hardMax);
  }

  while (capped.length > 0 && beaconPositionTailLength(capped, altitudeFt) > APRS_BEACON_COMMENT_MAX) {
    capped = capped.slice(0, -1);
  }

  return capped;
}

export function beaconCommentError(text: string, altitudeFt?: number): string | undefined {
  if (text.length === 0) {
    return undefined;
  }

  const max = beaconCommentMaxLength(altitudeFt);

  if (text.length > max) {
    return altitudeFt === undefined
      ? `Comment is limited to ${APRS_BEACON_COMMENT_MAX} characters`
      : `Comment is limited to ${APRS_BEACON_COMMENT_MAX_WITH_ALTITUDE} characters when altitude is set`;
  }

  if (altitudeFt !== undefined && beaconPositionTailLength(text, altitudeFt) > APRS_BEACON_COMMENT_MAX) {
    return `Comment with altitude must fit ${APRS_BEACON_COMMENT_MAX} characters in the position tail`;
  }

  if ([...text].some((character) => character.charCodeAt(0) < 0x20 || character.charCodeAt(0) > 0x7e)) {
    return 'Use printable ASCII in the comment';
  }

  if (/[{|~]/u.test(text)) {
    return 'The characters { | and ~ are reserved';
  }

  if (/\/A=/u.test(text)) {
    return 'Altitude belongs in the altitude field, not the comment';
  }

  if (/^\d{3}\/\d{3}/u.test(text)) {
    return 'A comment cannot start with course and speed';
  }

  return undefined;
}

export function beaconAltitudeError(feetText: string): string | undefined {
  const trimmed = feetText.trim();

  if (trimmed.length === 0) {
    return undefined;
  }

  const feet = Number(trimmed);

  if (!Number.isInteger(feet) || feet < 0 || feet > 999_999) {
    return 'Enter altitude in feet from 0 to 999999';
  }

  return undefined;
}

export function beaconPathError(pathText: string): string | undefined {
  const trimmed = pathText.trim();

  if (trimmed.length === 0) {
    return undefined;
  }

  const hops = trimmed.split(',').map((hop) => hop.trim()).filter((hop) => hop.length > 0);

  if (hops.length > APRS_BEACON_MAX_PATH_HOPS) {
    return `Use at most ${APRS_BEACON_MAX_PATH_HOPS} digipeaters`;
  }

  for (const hop of hops) {
    if (!canonicalAx25Call(hop)) {
      return 'Use valid digipeater callsigns, for example WIDE1-1';
    }
  }

  return undefined;
}

export function parseAprsBeaconPath(pathText: string): Ax25Call[] | undefined {
  const err = beaconPathError(pathText);

  if (err) {
    return undefined;
  }

  const trimmed = pathText.trim();

  if (trimmed.length === 0) {
    return [];
  }

  const hops: Ax25Call[] = [];

  for (const hop of trimmed.split(',').map((entry) => entry.trim()).filter((entry) => entry.length > 0)) {
    const parsed = canonicalAx25Call(hop);

    if (!parsed) {
      return undefined;
    }

    hops.push(parsed);
  }

  return hops;
}

function formatAxis(degrees: number, negative: boolean, width: number): string | undefined {
  if (!Number.isFinite(degrees)) {
    return undefined;
  }

  const abs = Math.abs(degrees);
  const whole = Math.floor(abs + 1e-9);
  const minutes = (abs - whole) * 60;
  const minuteWhole = Math.floor(minutes + 1e-9);
  let hundredths = Math.round((minutes - minuteWhole) * 100 + 1e-9);

  let carryDegrees = 0;

  if (hundredths >= 100) {
    hundredths = 0;
    carryDegrees = 1;
  }

  let carryMinutes = 0;

  if (minuteWhole + carryDegrees >= 60) {
    carryMinutes = 1;
  }

  const d = whole + carryMinutes;
  const m = (minuteWhole + carryDegrees) % 60;
  const hem = negative ? (width === 2 ? 'S' : 'W') : (width === 2 ? 'N' : 'E');

  if (width === 2 && d > 90) {
    return undefined;
  }

  if (width === 3 && d > 180) {
    return undefined;
  }

  return `${String(d).padStart(width, '0')}${String(m).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}${hem}`;
}

export function formatAprsBeaconPositionBody(settings: SavedRadioAprsBeacon): string | undefined {
  if (beaconSymbolError(settings.symbolTable, settings.symbolCode)) {
    return undefined;
  }

  const comment = settings.comment ?? '';
  const commentError = beaconCommentError(comment, settings.altitudeFt);

  if (commentError) {
    return undefined;
  }

  const lat = formatAxis(settings.latitude, settings.latitude < 0, 2);
  const lon = formatAxis(settings.longitude, settings.longitude < 0, 3);

  if (!lat || !lon) {
    return undefined;
  }

  if (settings.altitudeFt !== undefined) {
    const feet = Math.round(settings.altitudeFt);

    if (feet < 0 || feet > 999_999) {
      return undefined;
    }
  }

  const tail = beaconPositionTail(comment, settings.altitudeFt);

  if (tail.length > APRS_BEACON_COMMENT_MAX) {
    return undefined;
  }

  return `=${lat}${settings.symbolTable}${lon}${settings.symbolCode}${tail}`;
}

/**
 * Parse decimal-degree text for the beacon form. Blank or whitespace is invalid (not 0,0).
 */
/**
 * Optional altitude from form text. Non-empty invalid text returns an error instead of dropping the field.
 */
export function parseBeaconAltitudeFeet(altitudeText: string): { feet?: number; error?: string } {
  const trimmed = altitudeText.trim();

  if (trimmed.length === 0) {
    return {};
  }

  const error = beaconAltitudeError(altitudeText);

  if (error) {
    return { error };
  }

  return { feet: Number(trimmed) };
}

/** Non-position beacon fields from the modal form (altitude, comment, path, symbol, interval). */
export function applyBeaconFormSharedFields(
  base: SavedRadioAprsBeacon,
  form: { altitudeText: string; symbolTable: string; symbolCode: string },
): SavedRadioAprsBeacon | undefined {
  const altitude = parseBeaconAltitudeFeet(form.altitudeText);

  if (altitude.error) {
    return undefined;
  }

  const altitudeFt = altitude.feet;
  const { altitudeFt: _droppedAlt, comment: _legacyComment, comments: baseComments, ...baseRest } = base;
  const comments = normalizeBeaconCommentsList(baseComments ?? beaconCommentsList(base), altitudeFt);

  return {
    ...baseRest,
    intervalMinutes: clampBeaconIntervalMinutes(base.intervalMinutes),
    symbolTable: form.symbolTable,
    symbolCode: form.symbolCode,
    ...(comments ? { comments } : {}),
    ...(altitudeFt !== undefined ? { altitudeFt } : {}),
  };
}

export function parseBeaconDecimalDegrees(latText: string, lonText: string): { latitude: number; longitude: number } | undefined {
  const latTrim = latText.trim();
  const lonTrim = lonText.trim();

  if (latTrim.length === 0 || lonTrim.length === 0) {
    return undefined;
  }

  const latitude = Number(latTrim);
  const longitude = Number(lonTrim);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !isValidLatitude(latitude) || !isValidLongitude(longitude)) {
    return undefined;
  }

  return { latitude, longitude };
}

/**
 * AX.25 UI bytes for one messaging-capable position beacon. KISS wrapping is separate.
 */
export function encodeAprsBeaconFrame(source: Ax25Call, settings: SavedRadioAprsBeacon): Uint8Array | undefined {
  const info = formatAprsBeaconPositionBody(settings);

  if (!info) {
    return undefined;
  }

  const path = parseAprsBeaconPath(settings.path);

  if (path === undefined) {
    return undefined;
  }

  return encodeAx25Ui(source, info, path, APRS_BEACON_TOCALL);
}

export function aprsBeaconSettingsError(settings: SavedRadioAprsBeacon): string | undefined {
  if (!isValidLatitude(settings.latitude) || !isValidLongitude(settings.longitude)) {
    return 'Enter a valid latitude and longitude';
  }

  const symbolErr = beaconSymbolError(settings.symbolTable, settings.symbolCode);

  if (symbolErr) {
    return symbolErr;
  }

  const comments = beaconCommentsList(settings);

  if (comments) {
    for (let index = 0; index < comments.length; index += 1) {
      const err = beaconCommentError(comments[index]!, settings.altitudeFt);

      if (err) {
        return `Message ${index + 1}: ${err}`;
      }
    }
  }

  const altitudeErr = settings.altitudeFt !== undefined
    ? beaconAltitudeError(String(settings.altitudeFt))
    : undefined;
  const pathErr = beaconPathError(settings.path);

  if (altitudeErr) {
    return altitudeErr;
  }

  if (pathErr) {
    return pathErr;
  }

  const sample = pickBeaconMessage(comments, 0);
  const encodeSettings: SavedRadioAprsBeacon = {
    ...settings,
    comment: undefined,
    comments: undefined,
    ...(sample.comment ? { comment: sample.comment } : {}),
  };

  return formatAprsBeaconPositionBody(encodeSettings) ? undefined : 'The position could not be encoded';
}
