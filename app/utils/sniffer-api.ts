export type SnifferDirection = 'COMPUTER->RADIO' | 'RADIO->COMPUTER';

export interface SnifferPacket {
  id: number;
  timestamp: string;
  elapsedMs: number;
  direction: SnifferDirection;
  data: number[];
  description?: string;
}

export interface SerialPortInfo {
  path: string;
  manufacturer?: string;
  serialNumber?: string;
  pnpId?: string;
  locationId?: string;
  productId?: string;
  vendorId?: string;
}

export interface SnifferStatus {
  running: boolean;
  computerPort?: string;
  radioPort?: string;
  baudRate?: number;
  radioBaudRate?: number;
  computerBaudRate?: number;
  logFile?: string;
  startedAt?: string;
  packetCount: number;
  bytesComputerToRadio?: number;
  bytesRadioToComputer?: number;
  writeErrors?: number;
  computerPortOpen?: boolean;
  radioPortOpen?: boolean;
  warnings?: string[];
  bestEffortModem?: boolean;
}

export type SnifferBaudPort = 'radio' | 'computer' | 'both';

export interface SnifferBaudChange {
  port: SnifferBaudPort;
  path: string;
  previousBaudRate: number;
  baudRate: number;
  applied: boolean;
  warnings?: string[];
  elapsedMs: number;
  timestamp: string;
}

export interface SnifferBaudMarker {
  id: number;
  timestamp: string;
  elapsedMs: number;
  change: SnifferBaudChange;
}

export type SnifferTrafficRow =
  | { kind: 'packet'; key: string; packet: SnifferPacket }
  | { kind: 'baud'; key: string; marker: SnifferBaudMarker };

export type SnifferEvent =
  | { type: 'status'; status: SnifferStatus }
  | { type: 'packet'; packet: SnifferPacket }
  | { type: 'error'; message: string; source?: 'computer' | 'radio' }
  | { type: 'baud'; change: SnifferBaudChange };

export interface SnifferHealth {
  ok: boolean;
  service: string;
  version?: string;
}

export interface SnifferPortsResponse {
  ports: SerialPortInfo[];
}

export interface SnifferLogResponse {
  status: SnifferStatus;
  packets: SnifferPacket[];
  file: {
    path?: string;
    data?: unknown;
  };
}

/**
 * Extract a human-readable message from an ofetch / $fetch failure.
 */
export function snifferFetchErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const fetchError = error as {
      data?: { statusMessage?: string; message?: string };
      statusMessage?: string;
      message?: string;
    };

    return fetchError.data?.statusMessage ?? fetchError.data?.message ?? fetchError.statusMessage ?? fetchError.message ?? 'Request failed';
  }

  return 'Request failed';
}

export function snifferPacketToHex(data: number[]): string {
  return data.map((byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}

/**
 * The status poll can report frames the live stream never delivered.
 * A cleared list stays empty until a newer frame id arrives.
 */
export function snifferPacketsNeedReload(localCount: number, serverCount: number, clearedThroughPacketId: number): boolean {
  if (serverCount <= localCount) {
    return false;
  }

  if (localCount === 0 && serverCount <= clearedThroughPacketId) {
    return false;
  }

  return true;
}

/** Keep the newest copy of each frame and hide ones cleared from the list. */
export function mergeSnifferPackets(current: SnifferPacket[], incoming: SnifferPacket[], clearedThroughPacketId: number): SnifferPacket[] {
  const byId = new Map<number, SnifferPacket>();

  for (const packet of [...current, ...incoming]) {
    if (packet.id > clearedThroughPacketId) {
      byId.set(packet.id, packet);
    }
  }

  return [...byId.values()].sort((left, right) => left.id - right.id);
}

/** Browser EventSource.CONNECTING — auto-reconnect in progress. */
export const EVENT_SOURCE_CONNECTING = 0;

/**
 * Decide what to do when a sniffer SSE stream errors.
 *
 * EventSource fires `error` when we close it (stale instance) and while it is
 * reconnecting. Those must not mark the sniffer unreachable; health polling
 * owns that. Only drop the handle when this instance is current and no longer
 * connecting, so the next health tick can open a new stream.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseSnifferBaudChange(value: unknown): SnifferBaudChange | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const port = value.port;
  if (port !== 'radio' && port !== 'computer' && port !== 'both') {
    return undefined;
  }

  if (
    typeof value.path !== 'string' ||
    typeof value.previousBaudRate !== 'number' ||
    typeof value.baudRate !== 'number' ||
    typeof value.applied !== 'boolean' ||
    typeof value.elapsedMs !== 'number' ||
    typeof value.timestamp !== 'string'
  ) {
    return undefined;
  }

  const warnings = Array.isArray(value.warnings)
    ? value.warnings.filter((item): item is string => typeof item === 'string')
    : undefined;

  return {
    port,
    path: value.path,
    previousBaudRate: value.previousBaudRate,
    baudRate: value.baudRate,
    applied: value.applied,
    warnings,
    elapsedMs: value.elapsedMs,
    timestamp: value.timestamp,
  };
}

export function snifferBaudMarkersFromLog(log: unknown): SnifferBaudMarker[] {
  if (!isRecord(log) || !Array.isArray(log.events)) {
    return [];
  }

  const markers: SnifferBaudMarker[] = [];
  let nextId = 1;

  for (const raw of log.events) {
    if (!isRecord(raw) || raw.type !== 'baud') {
      continue;
    }

    const change = parseSnifferBaudChange(raw);
    if (!change) {
      continue;
    }

    markers.push({
      id: nextId,
      timestamp: change.timestamp,
      elapsedMs: change.elapsedMs,
      change,
    });
    nextId += 1;
  }

  return markers;
}

export function snifferBaudMarkerLabel(marker: SnifferBaudMarker): string {
  const { change } = marker;
  const appliedNote = change.applied ? '' : ' (PTY, not applied)';
  return `${change.port} ${change.previousBaudRate} → ${change.baudRate}${appliedNote}`;
}

/**
 * Merge coalesced packets with baud markers for the traffic panel (sorted by elapsedMs).
 */
export function snifferTrafficRows(packets: SnifferPacket[], markers: SnifferBaudMarker[]): SnifferTrafficRow[] {
  if (markers.length === 0) {
    return packets.map((packet) => ({ kind: 'packet' as const, key: `p-${packet.id}`, packet }));
  }

  const rows: SnifferTrafficRow[] = [
    ...packets.map((packet) => ({ kind: 'packet' as const, key: `p-${packet.id}`, packet })),
    ...markers.map((marker) => ({ kind: 'baud' as const, key: `b-${marker.id}`, marker })),
  ];

  rows.sort((left, right) => {
    const leftMs = left.kind === 'packet' ? left.packet.elapsedMs : left.marker.elapsedMs;
    const rightMs = right.kind === 'packet' ? right.packet.elapsedMs : right.marker.elapsedMs;

    if (leftMs !== rightMs) {
      return leftMs - rightMs;
    }

    const leftId = left.kind === 'packet' ? left.packet.id : left.marker.id;
    const rightId = right.kind === 'packet' ? right.packet.id : right.marker.id;
    return leftId - rightId;
  });

  return rows;
}

export function snifferEventSourceErrorAction(options: {
  current: object | undefined;
  source: object;
  readyState: number;
}): 'ignore' | 'drop' {
  if (options.current !== options.source) {
    return 'ignore';
  }

  if (options.readyState === EVENT_SOURCE_CONNECTING) {
    return 'ignore';
  }

  return 'drop';
}
