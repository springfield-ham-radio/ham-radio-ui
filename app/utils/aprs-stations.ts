import type { AprsDecodedPacket, AprsPosition, AprsWeather } from '~/utils/aprs-decode';

/** Oldest stations past this count are dropped. */
export const APRS_STATION_LIMIT = 2000;

/** Oldest raw lines past this count are dropped. */
export const APRS_LOG_LIMIT = 500;

export interface AprsTimed<T> {
  value: T;
  heardAt: string;
}

export interface AprsStation {
  callsign: string;
  packetCount: number;
  firstHeardAt?: string;
  lastHeardAt: string;
  lastHeardDirectAt?: string;
  lastHeardDigiAt?: string;
  lastHeardDigipeater?: string;
  lastHeardInternetAt?: string;
  lastHeardGate?: string;
  position?: AprsTimed<AprsPosition>;
  comment?: AprsTimed<string>;
  message?: AprsTimed<{ addressee: string; text: string; kind: 'text' | 'ack' | 'rej' }>;
  weather?: AprsTimed<AprsWeather>;
  courseDegrees?: AprsTimed<number>;
  speedKnots?: AprsTimed<number>;
  altitude?: AprsTimed<string>;
  statusText?: AprsTimed<string>;
  positionComment?: AprsTimed<string>;
  reportedName?: AprsTimed<string>;
  reportedPosition?: AprsTimed<AprsPosition>;
  lastPacket: AprsDecodedPacket;
}

export interface AprsLogLine {
  id: number;
  receivedAt: string;
  text: string;
  disposition: 'decoded' | 'unsupported' | 'unparsed' | 'nmea';
  note?: string;
}

export interface AprsFoldState {
  stations: AprsStation[];
  stationIndex: Map<string, number>;
  log: AprsLogLine[];
  nextLogId: number;
}

export function createAprsFoldState(options?: {
  stations?: AprsStation[];
  stationIndex?: Map<string, number>;
}): AprsFoldState {
  const stations = options?.stations ?? [];

  return {
    stations,
    stationIndex: options?.stationIndex ?? new Map(),
    log: [],
    nextLogId: 1,
  };
}

function rebuildStationIndex(state: AprsFoldState): void {
  state.stationIndex.clear();

  for (let index = 0; index < state.stations.length; index += 1) {
    state.stationIndex.set(state.stations[index]!.callsign, index);
  }
}

function moveStationToFront(state: AprsFoldState, index: number): void {
  if (index <= 0) {
    return;
  }

  const station = state.stations[index]!;

  state.stations.splice(index, 1);
  state.stations.unshift(station);

  for (let position = 0; position <= index; position += 1) {
    state.stationIndex.set(state.stations[position]!.callsign, position);
  }
}

function trimStationCap(state: AprsFoldState): void {
  if (state.stations.length <= APRS_STATION_LIMIT) {
    return;
  }

  state.stations.length = APRS_STATION_LIMIT;
  rebuildStationIndex(state);
}

export type AprsFoldOrigin = 'received' | 'transmitted';

export interface FoldAprsLineOptions {
  origin?: AprsFoldOrigin;
}

/**
 * Fold one finished line into the station list and the raw log.
 *
 * A later packet replaces only the fields it actually carries. A message
 * keeps the earlier position. An object position is stored separately and
 * does not replace the transmitting station's position.
 */
export function foldAprsLine(
  state: AprsFoldState,
  text: string,
  packet: AprsDecodedPacket,
  receivedAt: string,
  options?: FoldAprsLineOptions,
): AprsStation | undefined {
  state.log.push({
    id: state.nextLogId,
    receivedAt,
    text,
    disposition: logDisposition(packet),
    note: packet.unsupportedReason,
  });
  state.nextLogId += 1;

  if (state.log.length > APRS_LOG_LIMIT) {
    state.log.splice(0, state.log.length - APRS_LOG_LIMIT);
  }

  if (!packet.source) {
    return undefined;
  }

  let existingIndex = state.stationIndex.get(packet.source);
  let existing = existingIndex !== undefined ? state.stations[existingIndex] : undefined;

  if (existing && existing.callsign !== packet.source) {
    existing = undefined;
    existingIndex = undefined;
  }

  const station: AprsStation = existing ?? {
    callsign: packet.source,
    packetCount: 0,
    firstHeardAt: receivedAt,
    lastHeardAt: receivedAt,
    lastPacket: packet,
  };

  station.packetCount += 1;
  station.lastHeardAt = receivedAt;
  station.lastPacket = packet;
  replaceField(station, 'comment', packet.comment, receivedAt);
  replaceField(station, 'positionComment', packet.positionComment, receivedAt);
  replaceField(station, 'courseDegrees', packet.courseDegrees, receivedAt);
  replaceField(station, 'speedKnots', packet.speedKnots, receivedAt);
  replaceField(station, 'altitude', packet.altitude, receivedAt);
  replaceField(station, 'statusText', packet.statusText, receivedAt);
  replaceField(station, 'reportedName', packet.reportedName, receivedAt);

  if (packet.position) {
    station.position = { value: packet.position, heardAt: receivedAt };
  }

  if (packet.reportedPosition) {
    station.reportedPosition = { value: packet.reportedPosition, heardAt: receivedAt };
  }

  if (packet.weather) {
    station.weather = { value: packet.weather, heardAt: receivedAt };
  }

  if (packet.messageAddressee !== undefined && packet.messageText !== undefined && packet.messageKind) {
    station.message = {
      value: { addressee: packet.messageAddressee, text: packet.messageText, kind: packet.messageKind },
      heardAt: receivedAt,
    };
  }

  if (options?.origin !== 'transmitted' && packet.heard) {
    if (packet.heard.kind === 'direct') {
      station.lastHeardDirectAt = receivedAt;
    } else if (packet.heard.kind === 'digipeated') {
      station.lastHeardDigiAt = receivedAt;

      if (packet.heard.via) {
        station.lastHeardDigipeater = packet.heard.via;
      }
    } else if (packet.heard.kind === 'internet') {
      station.lastHeardInternetAt = receivedAt;

      if (packet.heard.via) {
        station.lastHeardGate = packet.heard.via;
      }
    }
  }

  if (!existing) {
    state.stations.unshift(station);
    state.stationIndex.set(station.callsign, 0);

    for (let index = 1; index < state.stations.length; index += 1) {
      state.stationIndex.set(state.stations[index]!.callsign, index);
    }
  } else if (existingIndex !== undefined && existingIndex > 0) {
    moveStationToFront(state, existingIndex);
  }

  trimStationCap(state);

  if (options?.origin === 'transmitted') {
    return undefined;
  }

  return station;
}

function replaceField<K extends 'comment' | 'positionComment' | 'courseDegrees' | 'speedKnots' | 'altitude' | 'statusText' | 'reportedName'>(
  station: AprsStation,
  key: K,
  value: AprsStation[K] extends AprsTimed<infer V> | undefined ? V : never,
  heardAt: string,
): void {
  if (value === undefined) {
    return;
  }

  station[key] = { value, heardAt } as AprsStation[K];
}

function logDisposition(packet: AprsDecodedPacket): AprsLogLine['disposition'] {
  if (packet.kind === 'unparsed') {
    return 'unparsed';
  }

  if (packet.kind === 'nmea') {
    return 'nmea';
  }

  if (packet.kind === 'unsupported' || packet.unsupportedReason) {
    return 'unsupported';
  }

  return 'decoded';
}

function mergeHeardTimestamp(
  leftAt: string | undefined,
  leftVia: string | undefined,
  rightAt: string | undefined,
  rightVia: string | undefined,
): { at?: string; via?: string } {
  if (!rightAt) {
    return { at: leftAt, via: leftVia };
  }

  if (!leftAt || rightAt > leftAt) {
    return { at: rightAt, via: rightVia ?? leftVia };
  }

  return { at: leftAt, via: leftVia };
}

/** Combine heard-path timestamps from two snapshots of the same callsign. */
export function mergeAprsStationHeardFields(target: AprsStation, other: AprsStation): void {
  const direct = mergeHeardTimestamp(target.lastHeardDirectAt, undefined, other.lastHeardDirectAt, undefined);
  target.lastHeardDirectAt = direct.at;

  const digi = mergeHeardTimestamp(
    target.lastHeardDigiAt,
    target.lastHeardDigipeater,
    other.lastHeardDigiAt,
    other.lastHeardDigipeater,
  );
  target.lastHeardDigiAt = digi.at;
  target.lastHeardDigipeater = digi.via;

  const internet = mergeHeardTimestamp(target.lastHeardInternetAt, target.lastHeardGate, other.lastHeardInternetAt, other.lastHeardGate);
  target.lastHeardInternetAt = internet.at;
  target.lastHeardGate = internet.via;
}