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
  lastPacket: AprsDecodedPacket;
  /** Set only on object/item entries. Absent means an ordinary station. */
  object?: {
    kind: 'object' | 'item';
    /** Object or item name, trimmed, case-sensitive as sent. */
    name: string;
    /** AX.25 source that transmitted the latest report. */
    sender: string;
  };
}

/** `<sender>><name>`. `>` cannot appear in an AX.25 callsign, so keys never collide with stations. */
export function aprsObjectKey(sender: string, name: string): string {
  return `${sender}>${name}`;
}

export function isAprsObjectEntry(entry: AprsStation): boolean {
  return entry.object !== undefined;
}

export function aprsEntryDisplayName(entry: AprsStation): string {
  return entry.object?.name ?? entry.callsign;
}

/** MapLibre `[longitude, latitude]` for a plottable APRS entry, or undefined when absent. */
export function aprsStationMapLngLat(entry: AprsStation): [number, number] | undefined {
  const position = entry.position?.value;

  if (!position) {
    return undefined;
  }

  const { latitude, longitude } = position;

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return undefined;
  }

  return [longitude, latitude];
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
  stationByCall: Map<string, AprsStation>;
  log: AprsLogLine[];
  nextLogId: number;
}

export interface AprsFoldLineResult {
  heard: AprsStation[];
  deletedKeys: string[];
}

export function createAprsFoldState(options?: {
  stations?: AprsStation[];
  stationByCall?: Map<string, AprsStation>;
}): AprsFoldState {
  return {
    stations: options?.stations ?? [],
    stationByCall: options?.stationByCall ?? new Map(),
    log: [],
    nextLogId: 1,
  };
}

function moveStationToFront(state: AprsFoldState, station: AprsStation): void {
  const index = state.stations.indexOf(station);

  if (index <= 0) {
    return;
  }

  state.stations.splice(index, 1);
  state.stations.unshift(station);
}

function removeStationByKey(state: AprsFoldState, key: string): void {
  const existing = state.stationByCall.get(key);

  if (!existing) {
    return;
  }

  state.stationByCall.delete(key);
  const index = state.stations.indexOf(existing);

  if (index >= 0) {
    state.stations.splice(index, 1);
  }
}

function trimStationCap(state: AprsFoldState): void {
  while (state.stations.length > APRS_STATION_LIMIT) {
    const dropped = state.stations.pop()!;

    if (state.stationByCall.get(dropped.callsign) === dropped) {
      state.stationByCall.delete(dropped.callsign);
    }
  }
}

function isPlottableAprsPosition(position: AprsPosition | undefined): position is AprsPosition {
  if (!position) {
    return false;
  }

  const { latitude, longitude } = position;

  return (
    Number.isFinite(latitude)
    && Number.isFinite(longitude)
    && latitude >= -90
    && latitude <= 90
    && longitude >= -180
    && longitude <= 180
  );
}

function applyHeardPath(station: AprsStation, packet: AprsDecodedPacket, receivedAt: string): void {
  if (!packet.heard) {
    return;
  }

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

export type AprsFoldOrigin = 'received' | 'transmitted';

export interface FoldAprsLineOptions {
  origin?: AprsFoldOrigin;
}

/**
 * Fold one finished line into the station list and the raw log.
 *
 * A later packet replaces only the fields it actually carries. A message
 * keeps the earlier position. Object and item positions become separate entries.
 */
export function foldAprsLine(
  state: AprsFoldState,
  text: string,
  packet: AprsDecodedPacket,
  receivedAt: string,
  options?: FoldAprsLineOptions,
): AprsFoldLineResult {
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
    return { heard: [], deletedKeys: [] };
  }

  const isObjectPacket = packet.kind === 'object' || packet.kind === 'item';
  const existing = state.stationByCall.get(packet.source);
  const sender: AprsStation = existing ?? {
    callsign: packet.source,
    packetCount: 0,
    firstHeardAt: receivedAt,
    lastHeardAt: receivedAt,
    lastPacket: packet,
  };

  sender.packetCount += 1;
  sender.lastHeardAt = receivedAt;
  sender.lastPacket = packet;

  if (!isObjectPacket) {
    replaceField(sender, 'comment', packet.comment, receivedAt);
    replaceField(sender, 'positionComment', packet.positionComment, receivedAt);
    replaceField(sender, 'courseDegrees', packet.courseDegrees, receivedAt);
    replaceField(sender, 'speedKnots', packet.speedKnots, receivedAt);
    replaceField(sender, 'altitude', packet.altitude, receivedAt);
    replaceField(sender, 'statusText', packet.statusText, receivedAt);

    if (packet.position) {
      sender.position = { value: packet.position, heardAt: receivedAt };
    }

    if (packet.weather) {
      sender.weather = { value: packet.weather, heardAt: receivedAt };
    }

    if (packet.messageAddressee !== undefined && packet.messageText !== undefined && packet.messageKind) {
      sender.message = {
        value: { addressee: packet.messageAddressee, text: packet.messageText, kind: packet.messageKind },
        heardAt: receivedAt,
      };
    }
  }

  if (options?.origin !== 'transmitted') {
    applyHeardPath(sender, packet, receivedAt);
  }

  if (!existing) {
    state.stationByCall.set(sender.callsign, sender);
    state.stations.unshift(sender);
  } else {
    moveStationToFront(state, sender);
  }

  const heard: AprsStation[] = options?.origin === 'transmitted' ? [] : [sender];
  const deletedKeys: string[] = [];

  if (isObjectPacket) {
    const name = packet.reportedName?.trim();

    if (name) {
      const key = aprsObjectKey(packet.source, name);
      const objectKind = packet.kind === 'item' ? 'item' : 'object';

      if (packet.reportedActive === false) {
        if (state.stationByCall.has(key)) {
          removeStationByKey(state, key);
          deletedKeys.push(key);
        }
      } else if (packet.reportedActive === true && isPlottableAprsPosition(packet.reportedPosition)) {
        const objectExisting = state.stationByCall.get(key);
        const objectEntry: AprsStation = objectExisting ?? {
          callsign: key,
          packetCount: 0,
          firstHeardAt: receivedAt,
          lastHeardAt: receivedAt,
          lastPacket: packet,
          object: { kind: objectKind, name, sender: packet.source },
        };

        objectEntry.packetCount += 1;
        objectEntry.lastHeardAt = receivedAt;
        objectEntry.lastPacket = packet;
        objectEntry.object = { kind: objectKind, name, sender: packet.source };
        objectEntry.position = { value: packet.reportedPosition, heardAt: receivedAt };
        replaceField(objectEntry, 'comment', packet.comment, receivedAt);
        replaceField(objectEntry, 'positionComment', packet.positionComment, receivedAt);
        replaceField(objectEntry, 'courseDegrees', packet.courseDegrees, receivedAt);
        replaceField(objectEntry, 'speedKnots', packet.speedKnots, receivedAt);
        replaceField(objectEntry, 'altitude', packet.altitude, receivedAt);

        if (options?.origin !== 'transmitted') {
          applyHeardPath(objectEntry, packet, receivedAt);
        }

        if (!objectExisting) {
          state.stationByCall.set(key, objectEntry);
          state.stations.unshift(objectEntry);
        } else {
          moveStationToFront(state, objectEntry);
        }

        if (options?.origin !== 'transmitted') {
          heard.push(objectEntry);
        }
      }
    }
  }

  trimStationCap(state);

  if (options?.origin === 'transmitted') {
    return { heard: [], deletedKeys: [] };
  }

  return { heard, deletedKeys };
}

function replaceField<K extends 'comment' | 'positionComment' | 'courseDegrees' | 'speedKnots' | 'altitude' | 'statusText'>(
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