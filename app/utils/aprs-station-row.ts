import type { GeoPoint } from '@springfield/ham-radio-api';
import { aprsHopCount, aprsHeardStatusForRow, formatAprsAge } from '~/utils/aprs-station-filter';
import { aprsWeatherLines } from '~/utils/aprs-display';
import { compassPointBetween } from '~/utils/location-format';
import { haversineDistanceKm, latLonToMaidenhead } from '~/utils/maidenhead';
import { formatTripDistance, type DistanceUnit } from '~/utils/trip-channels';
import { formatTime } from '~/utils/time-format';
import type { TimeDisplaySettings } from '~/utils/time-display';
import {
  APRS_STATION_TYPE_LABEL,
  type AprsStationType,
} from '~/utils/aprs-type-filter';
import { isAprsObjectEntry, type AprsStation } from '~/utils/aprs-stations';

const APRS_MOBILE_SYMBOLS = new Set(['>', 'k', 'u', 'v', 'j', '<', 'b', 'R', 'U', 'f', 'p', 's', 'Y']);

function stationPositionSymbol(station: AprsStation): { symbolTable: string; symbolCode: string } | undefined {
  const symbol = station.position?.value ?? station.lastPacket.position;

  if (!symbol) {
    return undefined;
  }

  return { symbolTable: symbol.symbolTable, symbolCode: symbol.symbolCode };
}

function aprsSymbolIsMobile(symbolTable: string, symbolCode: string): boolean {
  if (symbolCode === '[') {
    return true;
  }

  if (APRS_MOBILE_SYMBOLS.has(symbolCode)) {
    return true;
  }

  return symbolTable !== '/' && APRS_MOBILE_SYMBOLS.has(symbolCode);
}

/** First-match station type for filters, map shapes, and row labels. */
export function aprsStationType(station: AprsStation): AprsStationType {
  if (isAprsObjectEntry(station)) {
    return 'object';
  }

  if (station.weather || stationPositionSymbol(station)?.symbolCode === '_') {
    return 'wx';
  }

  const symbol = stationPositionSymbol(station);

  if (symbol?.symbolCode === '&') {
    return 'igate';
  }

  if (symbol?.symbolCode === '#') {
    return 'digi';
  }

  if (symbol && aprsSymbolIsMobile(symbol.symbolTable, symbol.symbolCode)) {
    return 'mobile';
  }

  if (symbol?.symbolCode === '-') {
    return 'fixed';
  }

  return 'other';
}

export function aprsStationChipTypeLabel(type: AprsStationType): string {
  return APRS_STATION_TYPE_LABEL[type];
}

/** Short station kind from an APRS symbol, or undefined for symbols with no common name. */
export function aprsSymbolTypeLabel(symbolTable: string, symbolCode: string): string | undefined {
  if (symbolCode === '&') {
    return 'IGate';
  }

  if (symbolCode === '#') {
    return 'Digi';
  }

  if (symbolCode === '_') {
    return 'WX';
  }

  if (symbolCode === '[') {
    return 'Portable';
  }

  if (symbolTable === '/' && APRS_MOBILE_SYMBOLS.has(symbolCode)) {
    return 'Mobile';
  }

  return undefined;
}

export function aprsObjectByLine(station: AprsStation): string | undefined {
  if (!station.object) {
    return undefined;
  }

  const kind = station.object.kind === 'item' ? 'Item' : 'Object';

  return `${kind} by ${station.object.sender}`;
}

export function aprsStationTypeLabel(station: AprsStation): string {
  if (station.object) {
    return station.object.kind === 'item' ? 'Item' : 'Object';
  }

  const chip = aprsStationChipTypeLabel(aprsStationType(station));

  if (chip !== 'Other') {
    return chip;
  }

  if (station.message) {
    return 'Message';
  }

  if (station.statusText) {
    return 'Status';
  }

  const symbol = stationPositionSymbol(station);
  const symbolType = symbol ? aprsSymbolTypeLabel(symbol.symbolTable, symbol.symbolCode) : undefined;

  if (symbolType) {
    return symbolType;
  }

  return 'Other';
}

export function aprsStationGrid(station: AprsStation): string | undefined {
  const grid = station.position?.value.grid?.trim();

  if (grid) {
    return grid.length > 4 ? `${grid.slice(0, 4)}${grid.slice(4).toLowerCase()}` : grid;
  }

  const position = station.position?.value;

  if (!position) {
    return undefined;
  }

  return latLonToMaidenhead(position.latitude, position.longitude, 6);
}

export function aprsStationDistanceCompact(
  station: AprsStation,
  home: GeoPoint | undefined,
  unit: DistanceUnit,
): string | undefined {
  const position = station.position?.value;

  if (!position || !home) {
    return undefined;
  }

  const target = { latitude: position.latitude, longitude: position.longitude };

  return `${formatTripDistance(haversineDistanceKm(home, target), unit)} ${compassPointBetween(home, target)}`;
}

export function aprsStationRowLine2(
  station: AprsStation,
  home: GeoPoint | undefined,
  unit: DistanceUnit,
): { left: string; right: string } {
  const left = isAprsObjectEntry(station) ? aprsStationTypeLabel(station) : aprsStationTypeLabel(station);
  const compact = aprsStationDistanceCompact(station, home, unit);
  const grid = aprsStationGrid(station);

  if (compact && grid) {
    return { left, right: `${compact} · ${grid}` };
  }

  if (compact) {
    return { left, right: compact };
  }

  if (grid) {
    return { left, right: grid };
  }

  return { left, right: station.position?.value.label ?? 'No position' };
}

export function aprsStationSummaryLine(station: AprsStation): string {
  if (station.comment?.value?.trim()) {
    return station.comment.value.trim();
  }

  if (station.weather) {
    const lines = aprsWeatherLines(station.weather.value);

    if (lines[0]) {
      return lines[0];
    }
  }

  if (station.statusText?.value?.trim()) {
    return station.statusText.value.trim();
  }

  if (station.positionComment?.value?.trim()) {
    return station.positionComment.value.trim();
  }

  return '—';
}

export function aprsHeardHeroLabel(station: AprsStation, nowMs: number): string {
  const status = aprsHeardStatusForRow(station, nowMs);
  const hops = aprsHopCount(station);

  if (status === 'direct' || hops === 0) {
    return 'Direct · No Digipeater';
  }

  if (status === 'internet') {
    return 'Internet';
  }

  const via = station.lastHeardDigipeater?.trim();

  if (via) {
    return `${hops} hop${hops === 1 ? '' : 's'} via ${via}`;
  }

  return `${hops} hop${hops === 1 ? '' : 's'}`;
}

export function aprsInspectorSubtitle(input: {
  station: AprsStation;
  home?: GeoPoint;
  mineCall?: string;
  distanceUnit: DistanceUnit;
  nowMs: number;
  timeDisplay: TimeDisplaySettings;
  timeZone?: string;
}): string {
  const compact = aprsStationDistanceCompact(input.station, input.home, input.distanceUnit);
  const grid = aprsStationGrid(input.station);
  const heardAt = formatTime(input.station.lastHeardAt, input.timeDisplay, { seconds: true, timeZone: input.timeZone });
  const age = formatAprsAge(input.station.lastHeardAt, input.nowMs);
  const parts: string[] = [];

  if (compact && input.mineCall?.trim()) {
    parts.push(`${compact} of ${input.mineCall.trim()}`);
  } else if (compact) {
    parts.push(compact);
  }

  if (grid) {
    parts.push(`Grid ${grid}`);
  }

  parts.push(`Last heard ${heardAt} (${age} ago)`);

  return parts.join(' · ');
}

/** @deprecated Prefer {@link aprsStationDistanceCompact}. */
export function aprsStationDistanceBearing(
  station: AprsStation,
  home: GeoPoint | undefined,
  unit: DistanceUnit,
): string | undefined {
  return aprsStationDistanceCompact(station, home, unit);
}
