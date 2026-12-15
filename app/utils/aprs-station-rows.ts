import { decodeAprsMonitorLine, formatAprsCoordinatePair } from '~/utils/aprs-decode';
import { locatedPoint } from '~/utils/location-format';
import type { SqlStatement } from '~/utils/sql-transaction';
import type { AprsStation, AprsTimed } from '~/utils/aprs-stations';

const EXTRA_STATION_KEYS = [
  'statusText',
  'courseDegrees',
  'speedKnots',
  'altitude',
  'weather',
  'positionComment',
] as const satisfies readonly (keyof AprsStation)[];

type ExtraStationKey = (typeof EXTRA_STATION_KEYS)[number];

export interface AprsStationRow {
  callsign: string;
  first_heard_at: number;
  last_heard_at: number;
  packet_count: number;
  last_heard_direct_at: number | null;
  last_heard_digi_at: number | null;
  last_digipeater: string | null;
  last_heard_internet_at: number | null;
  last_gate: string | null;
  latitude: number | null;
  longitude: number | null;
  position_heard_at: number | null;
  symbol_table: string | null;
  symbol_code: string | null;
  comment: string | null;
  comment_heard_at: number | null;
  last_path: string | null;
  last_raw: string | null;
  extras: string | null;
  updated_at: number;
}

export function isoToMs(iso: string | undefined): number | null {
  if (!iso) {
    return null;
  }

  const parsed = Date.parse(iso);

  return Number.isFinite(parsed) ? parsed : null;
}

function msToIso(ms: number | null | undefined): string | undefined {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) {
    return undefined;
  }

  return new Date(ms).toISOString();
}

function serializeExtras(station: AprsStation): string | null {
  const extras: Partial<Record<ExtraStationKey, AprsTimed<unknown>>> = {};

  for (const key of EXTRA_STATION_KEYS) {
    const value = station[key];

    if (value) {
      extras[key] = value;
    }
  }

  return Object.keys(extras).length > 0 ? JSON.stringify(extras) : null;
}

function applyExtras(station: AprsStation, extras: Partial<Record<ExtraStationKey, AprsTimed<unknown>>>): void {
  for (const key of EXTRA_STATION_KEYS) {
    const value = extras[key];

    if (value) {
      station[key] = value as AprsStation[typeof key];
    }
  }
}

function parseExtras(text: string | null): Partial<Record<ExtraStationKey, AprsTimed<unknown>>> {
  if (!text) {
    return {};
  }

  try {
    const value = JSON.parse(text) as Partial<Record<ExtraStationKey, AprsTimed<unknown>>>;

    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function nullableMaxTimestamp(column: string): string {
  return `${column} = COALESCE(MAX(aprs_stations.${column}, excluded.${column}), aprs_stations.${column}, excluded.${column})`;
}

function whenNewerPosition(column: string): string {
  const guard = `excluded.position_heard_at IS NOT NULL AND (aprs_stations.position_heard_at IS NULL OR excluded.position_heard_at >= aprs_stations.position_heard_at)`;

  return `${column} = CASE WHEN ${guard} THEN excluded.${column} ELSE aprs_stations.${column} END`;
}

export function buildAprsStationUpsertSql(): string {
  const positionCols = ['latitude', 'longitude', 'position_heard_at', 'symbol_table', 'symbol_code'];

  return `INSERT INTO aprs_stations (
      callsign, first_heard_at, last_heard_at, packet_count,
      last_heard_direct_at, last_heard_digi_at, last_digipeater,
      last_heard_internet_at, last_gate, latitude, longitude,
      position_heard_at, symbol_table, symbol_code, comment,
      comment_heard_at, last_path, last_raw, extras, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
    ON CONFLICT(callsign) DO UPDATE SET
      first_heard_at = MIN(aprs_stations.first_heard_at, excluded.first_heard_at),
      last_heard_at = MAX(aprs_stations.last_heard_at, excluded.last_heard_at),
      packet_count = MAX(aprs_stations.packet_count, excluded.packet_count),
      ${nullableMaxTimestamp('last_heard_direct_at')},
      ${nullableMaxTimestamp('last_heard_digi_at')},
      last_digipeater = CASE WHEN excluded.last_heard_digi_at IS NOT NULL AND (aprs_stations.last_heard_digi_at IS NULL OR excluded.last_heard_digi_at >= aprs_stations.last_heard_digi_at) THEN excluded.last_digipeater ELSE aprs_stations.last_digipeater END,
      ${nullableMaxTimestamp('last_heard_internet_at')},
      last_gate = CASE WHEN excluded.last_heard_internet_at IS NOT NULL AND (aprs_stations.last_heard_internet_at IS NULL OR excluded.last_heard_internet_at >= aprs_stations.last_heard_internet_at) THEN excluded.last_gate ELSE aprs_stations.last_gate END,
      ${positionCols.map((column) => whenNewerPosition(column)).join(',\n      ')},
      comment = CASE WHEN excluded.comment_heard_at IS NOT NULL AND (aprs_stations.comment_heard_at IS NULL OR excluded.comment_heard_at >= aprs_stations.comment_heard_at) THEN excluded.comment ELSE aprs_stations.comment END,
      ${nullableMaxTimestamp('comment_heard_at')},
      last_path = CASE WHEN excluded.last_heard_at >= aprs_stations.last_heard_at THEN excluded.last_path ELSE aprs_stations.last_path END,
      last_raw = CASE WHEN excluded.last_heard_at >= aprs_stations.last_heard_at THEN excluded.last_raw ELSE aprs_stations.last_raw END,
      extras = CASE WHEN excluded.last_heard_at >= aprs_stations.last_heard_at THEN excluded.extras ELSE aprs_stations.extras END,
      updated_at = excluded.updated_at`;
}

const UPSERT_SQL = buildAprsStationUpsertSql();

export function aprsStationToRow(station: AprsStation, updatedAtMs: number = Date.now()): AprsStationRow {
  const position = station.position?.value;
  const point = position ? locatedPoint(position.latitude, position.longitude) : undefined;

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
    extras: serializeExtras(station),
    updated_at: updatedAtMs,
  };
}

export function aprsRowToStation(row: AprsStationRow): AprsStation | undefined {
  const lastHeardAt = msToIso(row.last_heard_at);

  if (!lastHeardAt) {
    return undefined;
  }

  const raw = row.last_raw?.trim() ?? '';
  const lastPacket = raw.length > 0 ? decodeAprsMonitorLine(raw) : {
    kind: 'unsupported' as const,
    path: [],
    raw: '',
    unsupportedReason: 'Saved station',
    source: row.callsign,
  };

  if (!lastPacket.source) {
    lastPacket.source = row.callsign;
  }

  const station: AprsStation = {
    callsign: row.callsign,
    packetCount: row.packet_count,
    firstHeardAt: msToIso(row.first_heard_at) ?? lastHeardAt,
    lastHeardAt,
    lastHeardDirectAt: msToIso(row.last_heard_direct_at),
    lastHeardDigiAt: msToIso(row.last_heard_digi_at),
    lastHeardDigipeater: row.last_digipeater ?? undefined,
    lastHeardInternetAt: msToIso(row.last_heard_internet_at),
    lastHeardGate: row.last_gate ?? undefined,
    lastPacket,
  };

  if (row.latitude !== null && row.longitude !== null && row.symbol_table && row.symbol_code) {
    const heardAt = msToIso(row.position_heard_at) ?? lastHeardAt;

    station.position = {
      heardAt,
      value: {
        latitude: row.latitude,
        longitude: row.longitude,
        label: formatAprsCoordinatePair(row.latitude, row.longitude),
        symbolTable: row.symbol_table,
        symbolCode: row.symbol_code,
      },
    };
  }

  if (row.comment) {
    station.comment = {
      value: row.comment,
      heardAt: msToIso(row.comment_heard_at) ?? lastHeardAt,
    };
  }

  applyExtras(station, parseExtras(row.extras));

  return station;
}

export function aprsStationUpsertStatement(station: AprsStation, updatedAtMs: number = Date.now()): SqlStatement {
  const row = aprsStationToRow(station, updatedAtMs);

  return {
    sql: UPSERT_SQL,
    values: [
      row.callsign,
      row.first_heard_at,
      row.last_heard_at,
      row.packet_count,
      row.last_heard_direct_at,
      row.last_heard_digi_at,
      row.last_digipeater,
      row.last_heard_internet_at,
      row.last_gate,
      row.latitude,
      row.longitude,
      row.position_heard_at,
      row.symbol_table,
      row.symbol_code,
      row.comment,
      row.comment_heard_at,
      row.last_path,
      row.last_raw,
      row.extras,
      row.updated_at,
    ],
  };
}
