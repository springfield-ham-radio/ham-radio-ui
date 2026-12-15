import type { AprsStation } from '~/utils/aprs-stations';

/** Direct copy heard inside this window wins over a newer digipeated or internet copy. */
export const APRS_HEARD_DIRECT_WINDOW_MS = 30 * 60 * 1000;

/** Stations not heard within this window are drawn faded on the list and maps. */
export const APRS_STATION_STALE_MS = 24 * 60 * 60 * 1000;

export const APRS_STATION_STALE_OPACITY = 0.45;

export function isAprsStationStale(lastHeardAt: string, nowMs: number): boolean {
  const heardMs = Date.parse(lastHeardAt);

  if (!Number.isFinite(heardMs) || heardMs > nowMs) {
    return false;
  }

  return nowMs - heardMs > APRS_STATION_STALE_MS;
}

export const APRS_STATION_DIRECT_MARKER_COLOR = '#22c55e';

export const APRS_STATION_DIGI_MARKER_COLOR = '#a855f7';

export type AprsHeardPathKind = 'direct' | 'digipeated' | 'internet';

export interface AprsHeardPath {
  kind: AprsHeardPathKind;
  /** Digipeater call or igate/q-construct gate when known. */
  via?: string;
}

export type AprsHeardStatus = AprsHeardPathKind;

const Q_CONSTRUCT = /^Q[A-Z]{2}$/u;

function pathHopCall(hop: string): string {
  return hop.endsWith('*') ? hop.slice(0, -1) : hop;
}

function isInternetHop(hop: string): boolean {
  const call = pathHopCall(hop).toUpperCase();

  if (call === 'TCPIP' || call === 'TCPXX') {
    return true;
  }

  if (!hop.includes('-') && Q_CONSTRUCT.test(call)) {
    return true;
  }

  return false;
}

function isUsedHop(hop: string): boolean {
  return hop.endsWith('*');
}

/**
 * Classify how this packet reached the TNC from its TNC2 path (stars mark used digipeaters).
 */
export function classifyAprsHeardPath(path: readonly string[]): AprsHeardPath {
  if (path.length === 0) {
    return { kind: 'direct' };
  }

  let internetGate: string | undefined;

  for (let index = 0; index < path.length; index += 1) {
    const hop = path[index] ?? '';

    if (!isInternetHop(hop)) {
      continue;
    }

    const call = pathHopCall(hop);
    const next = path[index + 1];

    if (next !== undefined && !isInternetHop(next)) {
      return { kind: 'internet', via: pathHopCall(next) };
    }

    internetGate = call;
  }

  if (internetGate !== undefined) {
    return { kind: 'internet', via: internetGate };
  }

  let lastVia: string | undefined;

  for (const hop of path) {
    if (isUsedHop(hop)) {
      lastVia = pathHopCall(hop);
    }
  }

  if (lastVia !== undefined) {
    return { kind: 'digipeated', via: lastVia };
  }

  return { kind: 'direct' };
}

/**
 * Pin/list status for one station at `nowMs`.
 */
export function aprsStationHeardStatus(station: AprsStation, nowMs: number): AprsHeardStatus | undefined {
  const directAt = station.lastHeardDirectAt;
  const digiAt = station.lastHeardDigiAt;
  const internetAt = station.lastHeardInternetAt;

  if (directAt === undefined && digiAt === undefined && internetAt === undefined) {
    return undefined;
  }

  if (directAt !== undefined) {
    const directMs = Date.parse(directAt);

    if (Number.isFinite(directMs) && nowMs - directMs < APRS_HEARD_DIRECT_WINDOW_MS) {
      return 'direct';
    }
  }

  const candidates: Array<{ kind: AprsHeardStatus; at: string }> = [];

  if (directAt !== undefined) {
    candidates.push({ kind: 'direct', at: directAt });
  }

  if (digiAt !== undefined) {
    candidates.push({ kind: 'digipeated', at: digiAt });
  }

  if (internetAt !== undefined) {
    candidates.push({ kind: 'internet', at: internetAt });
  }

  candidates.sort((left, right) => right.at.localeCompare(left.at));

  return candidates[0]?.kind;
}

export function aprsHeardStatusLabel(status: AprsHeardStatus | undefined, via?: string): string | undefined {
  if (!status) {
    return undefined;
  }

  if (status === 'direct') {
    return 'Direct';
  }

  if (via && via.length > 0) {
    return status === 'internet' ? `via ${via}` : `via ${via}`;
  }

  return status === 'internet' ? 'via APRS-IS' : 'Via digipeater';
}

export function aprsHeardBadgeText(station: AprsStation, nowMs: number): string | undefined {
  const status = aprsStationHeardStatus(station, nowMs);

  if (!status) {
    return undefined;
  }

  if (status === 'direct') {
    return 'Direct';
  }

  const via = status === 'digipeated' ? station.lastHeardDigipeater : station.lastHeardGate;

  if (via) {
    return via.length > 12 ? `via ${via.slice(0, 10)}…` : `via ${via}`;
  }

  return status === 'internet' ? 'via IS' : 'via digi';
}

export function aprsHeardDetailPrimary(station: AprsStation, nowMs: number): string | undefined {
  const status = aprsStationHeardStatus(station, nowMs);

  return aprsHeardStatusLabel(status, aprsHeardViaForStatus(station, status));
}

export function aprsHeardDetailSecondary(station: AprsStation, nowMs: number): string | undefined {
  const primary = aprsStationHeardStatus(station, nowMs);

  if (!primary) {
    return undefined;
  }

  if (primary === 'direct' && (station.lastHeardDigiAt || station.lastHeardInternetAt)) {
    const digi = station.lastHeardDigiAt;
    const internet = station.lastHeardInternetAt;
    const later = [digi, internet].filter((value): value is string => value !== undefined).sort((a, b) => b.localeCompare(a))[0];

    if (later === digi && station.lastHeardDigipeater) {
      return `Also via ${station.lastHeardDigipeater}`;
    }

    if (later === internet) {
      return station.lastHeardGate ? `Also via ${station.lastHeardGate}` : 'Also via APRS-IS';
    }
  }

  if (primary !== 'direct' && station.lastHeardDirectAt) {
    return 'Also heard direct';
  }

  if (primary === 'digipeated' && station.lastHeardInternetAt) {
    return station.lastHeardGate ? `Also via ${station.lastHeardGate}` : 'Also via APRS-IS';
  }

  if (primary === 'internet' && station.lastHeardDigiAt && station.lastHeardDigipeater) {
    return `Also via ${station.lastHeardDigipeater}`;
  }

  return undefined;
}

export function aprsHeardPopupLine(station: AprsStation, nowMs: number): string | undefined {
  const status = aprsStationHeardStatus(station, nowMs);
  const label = aprsHeardStatusLabel(status, aprsHeardViaForStatus(station, status));

  return label ? `Heard ${label}` : undefined;
}

function aprsHeardViaForStatus(station: AprsStation, status: AprsHeardStatus | undefined): string | undefined {
  if (status === 'digipeated') {
    return station.lastHeardDigipeater;
  }

  if (status === 'internet') {
    return station.lastHeardGate;
  }

  return undefined;
}

export function aprsStationPassesDirectOnlyFilter(station: AprsStation, nowMs: number): boolean {
  return aprsStationHeardStatus(station, nowMs) === 'direct';
}

export function aprsMapHeardProperty(status: AprsHeardStatus | undefined): 'direct' | 'digi' | 'none' {
  if (status === 'direct') {
    return 'direct';
  }

  if (status === 'digipeated' || status === 'internet') {
    return 'digi';
  }

  return 'none';
}
