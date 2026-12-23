import {
  aprsStationHeardStatus,
  aprsStationPassesDirectOnlyFilter,
  isAprsStationStale,
  type AprsHeardStatus,
} from '~/utils/aprs-heard';
import { aprsStationType } from '~/utils/aprs-station-row';
import {
  aprsStationPassesHeardFilter,
  aprsStationTypeVisible,
  type AprsHeardFilter,
  type AprsStationType,
} from '~/utils/aprs-type-filter';
import type { AprsStation } from '~/utils/aprs-stations';

export type AprsStationFilterChip = 'all' | 'direct' | 'digi' | 'wx';

export function aprsHopCount(station: AprsStation, nowMs?: number): number {
  if (nowMs !== undefined && aprsStationHeardStatus(station, nowMs) === 'direct') {
    return 0;
  }

  const path = station.lastPacket.path;

  if (path.length === 0) {
    return 0;
  }

  const used = path.filter((hop) => hop.endsWith('*')).length;

  return used > 0 ? used : path.length;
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
    station.object?.name,
    station.object?.sender,
    station.comment?.value,
    station.position?.value.label,
    station.position?.value.grid,
    station.lastPacket.raw,
  ]
    .filter((part): part is string => typeof part === 'string')
    .map((part) => part.toLowerCase());

  return haystacks.some((part) => part.includes(needle));
}

export function aprsStationMatchesChip(
  station: AprsStation,
  chip: AprsStationFilterChip,
  nowMs: number,
): boolean {
  if (chip === 'direct') {
    return aprsStationPassesDirectOnlyFilter(station, nowMs);
  }

  if (chip === 'digi') {
    return aprsStationHeardStatus(station, nowMs) === 'digipeated';
  }

  if (chip === 'wx') {
    return aprsStationIsWx(station);
  }

  return true;
}

export function aprsStationFilterCounts(
  stations: readonly AprsStation[],
  options: { query: string; nowMs: number },
): Record<AprsStationFilterChip, number> {
  const matched = stations.filter((station) => stationMatchesAprsQuery(station, options.query));
  const chips: AprsStationFilterChip[] = ['all', 'direct', 'digi', 'wx'];
  const counts = Object.fromEntries(chips.map((chip) => [chip, 0])) as Record<AprsStationFilterChip, number>;

  for (const station of matched) {
    counts.all += 1;

    for (const chip of ['direct', 'digi', 'wx'] as const) {
      if (aprsStationMatchesChip(station, chip, options.nowMs)) {
        counts[chip] += 1;
      }
    }
  }

  return counts;
}

export function filterAprsStations(
  stations: readonly AprsStation[],
  options: { query: string; chip: AprsStationFilterChip; nowMs: number },
): AprsStation[] {
  return stations.filter((station) => {
    if (!stationMatchesAprsQuery(station, options.query)) {
      return false;
    }

    return aprsStationMatchesChip(station, options.chip, options.nowMs);
  });
}

export function filterAprsStationsByTypeAndHeard(
  stations: readonly AprsStation[],
  options: { query: string; hiddenTypes: readonly AprsStationType[]; heard: AprsHeardFilter; nowMs: number },
): AprsStation[] {
  return stations.filter((station) => {
    if (!stationMatchesAprsQuery(station, options.query)) {
      return false;
    }

    if (!aprsStationPassesHeardFilter(station, options.heard, options.nowMs)) {
      return false;
    }

    return aprsStationTypeVisible(aprsStationType(station), options.hiddenTypes);
  });
}

export function formatAprsAge(lastHeardAt: string | undefined, nowMs: number): string {
  if (!lastHeardAt) {
    return 'Never';
  }

  const heard = Date.parse(lastHeardAt);

  if (!Number.isFinite(heard)) {
    return 'Never';
  }

  const deltaMs = Math.max(0, nowMs - heard);
  const seconds = Math.floor(deltaMs / 1000);

  if (seconds < 60) {
    return `${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes}m`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours}h`;
  }

  const days = Math.floor(hours / 24);

  return `${days}d`;
}

/** @deprecated Prefer {@link formatAprsAge}. */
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