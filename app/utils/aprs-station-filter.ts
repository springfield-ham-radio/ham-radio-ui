import {
  aprsStationHeardStatus,
  aprsStationPassesDirectOnlyFilter,
  isAprsStationStale,
  type AprsHeardStatus,
} from '~/utils/aprs-heard';
import type { AprsStation } from '~/utils/aprs-stations';

export type AprsStationFilterChip = 'all' | 'direct' | 'digi' | 'wx';

export function aprsHopCount(station: AprsStation): number {
  const path = station.lastPacket.path;

  return path.length > 0 ? Math.max(0, path.length - 1) : 0;
}

export function aprsStationIsWx(station: AprsStation): boolean {
  return Boolean(station.weather) || station.lastPacket.position?.symbolCode === '_';
}

export function stationMatchesAprsQuery(station: AprsStation, query: string): boolean {
  const needle = query.trim().toLowerCase();

  if (!needle) {
    return true;
  }

  const haystacks = [
    station.callsign,
    station.comment?.value,
    station.position?.value.label,
    station.position?.value.grid,
    station.lastPacket.raw,
  ]
    .filter((part): part is string => typeof part === 'string')
    .map((part) => part.toLowerCase());

  return haystacks.some((part) => part.includes(needle));
}

export function filterAprsStations(
  stations: readonly AprsStation[],
  options: { query: string; chip: AprsStationFilterChip; nowMs: number },
): AprsStation[] {
  return stations.filter((station) => {
    if (!stationMatchesAprsQuery(station, options.query)) {
      return false;
    }

    if (options.chip === 'direct') {
      return aprsStationPassesDirectOnlyFilter(station, options.nowMs);
    }

    if (options.chip === 'digi') {
      return aprsStationHeardStatus(station, options.nowMs) === 'digipeated';
    }

    if (options.chip === 'wx') {
      return aprsStationIsWx(station);
    }

    return true;
  });
}

export function aprsRelativeAgeMinutes(lastHeardAt: string, nowMs: number): number {
  const heard = Date.parse(lastHeardAt);

  if (!Number.isFinite(heard)) {
    return 0;
  }

  return Math.max(0, Math.round((nowMs - heard) / 60_000));
}

export function aprsStaleBadgeVisible(station: AprsStation, nowMs: number): boolean {
  return isAprsStationStale(station.lastHeardAt, nowMs);
}

export function aprsHeardStatusForRow(station: AprsStation, nowMs: number): AprsHeardStatus | undefined {
  return aprsStationHeardStatus(station, nowMs);
}
