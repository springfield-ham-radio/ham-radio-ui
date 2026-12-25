import { decodeAprsMonitorLine, formatAprsCoordinatePair } from '~/utils/aprs-decode';
import { locatedPoint } from '~/utils/location-format';
import type { SqlStatement } from '~/utils/sql-transaction';
import type { AprsStation, AprsTimed } from '~/utils/aprs-stations';

const EXTRA_KEYS = ['statusText', 'courseDegrees', 'speedKnots', 'altitude', 'weather', 'positionComment'] as const satisfies readonly (keyof AprsStation)[];
type ExtraKey = (typeof EXTRA_KEYS)[number];

export interface AprsStationRow {
  callsign: string; first_heard_at: number; last_heard_at: number; packet_count: number;
  last_heard_direct_at: number | null; last_heard_digi_at: number | null; last_digipeater: string | null;
  last_heard_internet_at: number | null; last_gate: string | null; latitude: number | null; longitude: number | null;
  position_heard_at: number | null; symbol_table: string | null; symbol_code: string | null;
  comment: string | null; comment_heard_at: number | null; last_path: string | null; last_raw: string | null;
  extras: string | null; updated_at: number;
  entry_kind: string | null; object_name: string | null; sender: string | null;
}

export function isoToMs(iso: string | undefined): number | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

function msToIso(ms: number | null | undefined): string | undefined {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return undefined;
  return new Date(ms).toISOString();
}

const nullableMax = (c: string) => `${c} = COALESCE(MAX(aprs_stations.${c}, excluded.${c}), aprs_stations.${c}, excluded.${c})`;
const whenNewerPosition = (c: string) => {
  const g = 'excluded.position_heard_at IS NOT NULL AND (aprs_stations.position_heard_at IS NULL OR excluded.position_heard_at >= aprs_stations.position_heard_at)';
  return `${c} = CASE WHEN ${g} THEN excluded.${c} ELSE aprs_stations.${c} END`;
};
const whenNewerTs = (ts: string, val: string) =>
  `${val} = CASE WHEN excluded.${ts} IS NOT NULL AND (aprs_stations.${ts} IS NULL OR excluded.${ts} >= aprs_stations.${ts}) THEN excluded.${val} ELSE aprs_stations.${val} END`;
const whenLatest = (c: string) => `${c} = CASE WHEN excluded.last_heard_at >= aprs_stations.last_heard_at THEN excluded.${c} ELSE aprs_stations.${c} END`;

const UPSERT_SQL = (() => {
  const positionCols = ['latitude', 'longitude', 'position_heard_at', 'symbol_table', 'symbol_code'];
  const updates = [
    'first_heard_at = MIN(aprs_stations.first_heard_at, excluded.first_heard_at)',
    'last_heard_at = MAX(aprs_stations.last_heard_at, excluded.last_heard_at)',
    'packet_count = MAX(aprs_stations.packet_count, excluded.packet_count)',
    ...['last_heard_direct_at', 'last_heard_digi_at', 'last_heard_internet_at', 'comment_heard_at'].map(nullableMax),
    whenNewerTs('last_heard_digi_at', 'last_digipeater'),
    whenNewerTs('last_heard_internet_at', 'last_gate'),
    ...positionCols.map(whenNewerPosition),
    whenNewerTs('comment_heard_at', 'comment'),
    ...['last_path', 'last_raw', 'extras', 'entry_kind', 'object_name', 'sender'].map(whenLatest),
    'updated_at = excluded.updated_at',
  ];
  return `INSERT INTO aprs_stations (callsign, first_heard_at, last_heard_at, packet_count, last_heard_direct_at, last_heard_digi_at, last_digipeater, last_heard_internet_at, last_gate, latitude, longitude, position_heard_at, symbol_table, symbol_code, comment, comment_heard_at, last_path, last_raw, extras, updated_at, entry_kind, object_name, sender) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(callsign) DO UPDATE SET ${updates.join(', ')}`;
})();

export function buildAprsStationUpsertSql(): string {
  return UPSERT_SQL;
}

export function aprsStationToRow(station: AprsStation, updatedAtMs = Date.now()): AprsStationRow {
  const position = station.position?.value;
  const point = position ? locatedPoint(position.latitude, position.longitude) : undefined;
  const extras: Partial<Record<ExtraKey, AprsTimed<unknown>>> = {};
  for (const key of EXTRA_KEYS) {
    const value = station[key];
    if (value) extras[key] = value;
  }
  return {
    callsign: station.callsign,
    first_heard_at: isoToMs(station.firstHeardAt ?? station.lastHeardAt) ?? updatedAtMs,
    last_heard_at: isoToMs(station.lastHeardAt) ?? updatedAtMs,
    packet_count: station.packetCount,
    last_heard_direct_at: isoToMs(station.lastHeardDirectAt),
    last_heard_digi_at: isoToMs(station.lastHeardDigiAt),
    last_digipeater: station.lastHeardDigipeater ?? null,
    last_heard_internet_at: isoToMs(station.lastHeardInternetAt),
    last_gate: station.lastHeardGate ?? null,
    latitude: point?.latitude ?? null,
    longitude: point?.longitude ?? null,
    position_heard_at: isoToMs(station.position?.heardAt),
    symbol_table: position?.symbolTable ?? null,
    symbol_code: position?.symbolCode ?? null,
    comment: station.comment?.value ?? null,
    comment_heard_at: isoToMs(station.comment?.heardAt),
    last_path: station.lastPacket.path.length > 0 ? station.lastPacket.path.join(',') : null,
    last_raw: station.lastPacket.raw ?? null,
    extras: Object.keys(extras).length > 0 ? JSON.stringify(extras) : null,
    updated_at: updatedAtMs,
    entry_kind: station.object?.kind ?? null,
    object_name: station.object?.name ?? null,
    sender: station.object?.sender ?? null,
  };
}

export function aprsRowToStation(row: AprsStationRow): AprsStation | undefined {
  const lastHeardAt = msToIso(row.last_heard_at);
  if (!lastHeardAt) return undefined;
  const raw = row.last_raw?.trim() ?? '';
  const lastPacket = raw ? decodeAprsMonitorLine(raw) : { kind: 'unsupported' as const, path: [], raw: '', unsupportedReason: 'Saved station', source: row.callsign };
  if (!lastPacket.source) lastPacket.source = row.sender ?? row.callsign;
  const station: AprsStation = {
    callsign: row.callsign, packetCount: row.packet_count, firstHeardAt: msToIso(row.first_heard_at) ?? lastHeardAt, lastHeardAt,
    lastHeardDirectAt: msToIso(row.last_heard_direct_at), lastHeardDigiAt: msToIso(row.last_heard_digi_at), lastHeardDigipeater: row.last_digipeater ?? undefined,
    lastHeardInternetAt: msToIso(row.last_heard_internet_at), lastHeardGate: row.last_gate ?? undefined, lastPacket,
  };
  if (row.entry_kind === 'object' || row.entry_kind === 'item') {
    const name = row.object_name?.trim();
    const sender = row.sender?.trim();
    if (name && sender) {
      station.object = { kind: row.entry_kind, name, sender };
    }
  }
  if (row.latitude !== null && row.longitude !== null && row.symbol_table && row.symbol_code) {
    station.position = {
      heardAt: msToIso(row.position_heard_at) ?? lastHeardAt,
      value: { latitude: row.latitude, longitude: row.longitude, label: formatAprsCoordinatePair(row.latitude, row.longitude), symbolTable: row.symbol_table, symbolCode: row.symbol_code },
    };
  }
  if (row.comment) station.comment = { value: row.comment, heardAt: msToIso(row.comment_heard_at) ?? lastHeardAt };
  if (row.extras) {
    try {
      const parsed = JSON.parse(row.extras) as Partial<Record<ExtraKey, AprsTimed<unknown>>>;
      for (const key of EXTRA_KEYS) {
        const value = parsed[key];
        if (value) station[key] = value as AprsStation[typeof key];
      }
    } catch { /* ignore */ }
  }
  return station;
}

export function aprsStationUpsertStatement(station: AprsStation, updatedAtMs = Date.now()): SqlStatement {
  const row = aprsStationToRow(station, updatedAtMs);
  return {
    sql: UPSERT_SQL,
    values: [
      row.callsign, row.first_heard_at, row.last_heard_at, row.packet_count, row.last_heard_direct_at, row.last_heard_digi_at, row.last_digipeater,
      row.last_heard_internet_at, row.last_gate, row.latitude, row.longitude, row.position_heard_at, row.symbol_table, row.symbol_code, row.comment,
      row.comment_heard_at, row.last_path, row.last_raw, row.extras, row.updated_at, row.entry_kind, row.object_name, row.sender,
    ],
  };
}