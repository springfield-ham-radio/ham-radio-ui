import { decodeAprsMonitorLine, formatAprsCoordinatePair, type AprsWeather } from '~/utils/aprs-decode';
import { locatedPoint } from '~/utils/location-format';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import {
  aprsSharedStationList,
  clearAprsSharedStations,
  removeAprsSharedStations,
  replaceAprsSharedStations,
} from '~/utils/aprs-shared-stations';
import { readAprsStationSettings, type AprsStationSettings } from '~/utils/aprs-station-settings';
import { APRS_STATION_LIMIT, type AprsStation, type AprsTimed } from '~/utils/aprs-stations';
import { getStationLogDatabase } from '~/utils/station-log-db';
import { commitSqlTransaction, type SqlStatement } from '~/utils/sql-transaction';

export const APRS_STATION_FLUSH_MS = 5_000;
export const APRS_STATION_FLUSH_BATCH = 200;
const MS_PER_DAY = 86_400_000;

interface AprsStationExtras {
  statusText?: AprsTimed<string>;
  courseDegrees?: AprsTimed<number>;
  speedKnots?: AprsTimed<number>;
  altitude?: AprsTimed<string>;
  weather?: AprsTimed<AprsWeather>;
  positionComment?: AprsTimed<string>;
}

interface AprsStationRow {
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

let persistenceEnabled = false;
const dirty = new Map<string, AprsStation>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let flushInFlight: Promise<void> | undefined;
let lastFlushErrorLoggedAt = 0;
let expireTimer: ReturnType<typeof setInterval> | undefined;

function isoToMs(iso: string | undefined): number | null {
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
  const extras: AprsStationExtras = {};

  if (station.statusText) {
    extras.statusText = station.statusText;
  }

  if (station.courseDegrees) {
    extras.courseDegrees = station.courseDegrees;
  }

  if (station.speedKnots) {
    extras.speedKnots = station.speedKnots;
  }

  if (station.altitude) {
    extras.altitude = station.altitude;
  }

  if (station.weather) {
    extras.weather = station.weather;
  }

  if (station.positionComment) {
    extras.positionComment = station.positionComment;
  }

  return Object.keys(extras).length > 0 ? JSON.stringify(extras) : null;
}

function parseExtras(text: string | null): AprsStationExtras {
  if (!text) {
    return {};
  }

  try {
    const value = JSON.parse(text) as AprsStationExtras;

    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function pathLabel(packetPath: readonly string[]): string | undefined {
  if (packetPath.length === 0) {
    return undefined;
  }

  return packetPath.join(',');
}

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
    last_path: pathLabel(station.lastPacket.path) ?? null,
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

  const extras = parseExtras(row.extras);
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

  if (extras.statusText) {
    station.statusText = extras.statusText;
  }

  if (extras.courseDegrees) {
    station.courseDegrees = extras.courseDegrees;
  }

  if (extras.speedKnots) {
    station.speedKnots = extras.speedKnots;
  }

  if (extras.altitude) {
    station.altitude = extras.altitude;
  }

  if (extras.weather) {
    station.weather = extras.weather;
  }

  if (extras.positionComment) {
    station.positionComment = extras.positionComment;
  }

  return station;
}

function upsertStatement(row: AprsStationRow): SqlStatement {
  return {
    sql: `INSERT INTO aprs_stations (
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
      last_heard_direct_at = CASE
        WHEN excluded.last_heard_direct_at IS NULL THEN aprs_stations.last_heard_direct_at
        WHEN aprs_stations.last_heard_direct_at IS NULL THEN excluded.last_heard_direct_at
        ELSE MAX(aprs_stations.last_heard_direct_at, excluded.last_heard_direct_at)
      END,
      last_heard_digi_at = CASE
        WHEN excluded.last_heard_digi_at IS NULL THEN aprs_stations.last_heard_digi_at
        WHEN aprs_stations.last_heard_digi_at IS NULL THEN excluded.last_heard_digi_at
        ELSE MAX(aprs_stations.last_heard_digi_at, excluded.last_heard_digi_at)
      END,
      last_digipeater = CASE
        WHEN excluded.last_heard_digi_at IS NOT NULL AND (
          aprs_stations.last_heard_digi_at IS NULL OR excluded.last_heard_digi_at >= aprs_stations.last_heard_digi_at
        ) THEN excluded.last_digipeater
        ELSE aprs_stations.last_digipeater
      END,
      last_heard_internet_at = CASE
        WHEN excluded.last_heard_internet_at IS NULL THEN aprs_stations.last_heard_internet_at
        WHEN aprs_stations.last_heard_internet_at IS NULL THEN excluded.last_heard_internet_at
        ELSE MAX(aprs_stations.last_heard_internet_at, excluded.last_heard_internet_at)
      END,
      last_gate = CASE
        WHEN excluded.last_heard_internet_at IS NOT NULL AND (
          aprs_stations.last_heard_internet_at IS NULL OR excluded.last_heard_internet_at >= aprs_stations.last_heard_internet_at
        ) THEN excluded.last_gate
        ELSE aprs_stations.last_gate
      END,
      latitude = CASE
        WHEN excluded.position_heard_at IS NOT NULL AND (
          aprs_stations.position_heard_at IS NULL OR excluded.position_heard_at >= aprs_stations.position_heard_at
        ) THEN excluded.latitude
        ELSE aprs_stations.latitude
      END,
      longitude = CASE
        WHEN excluded.position_heard_at IS NOT NULL AND (
          aprs_stations.position_heard_at IS NULL OR excluded.position_heard_at >= aprs_stations.position_heard_at
        ) THEN excluded.longitude
        ELSE aprs_stations.longitude
      END,
      position_heard_at = CASE
        WHEN excluded.position_heard_at IS NULL THEN aprs_stations.position_heard_at
        WHEN aprs_stations.position_heard_at IS NULL THEN excluded.position_heard_at
        ELSE MAX(aprs_stations.position_heard_at, excluded.position_heard_at)
      END,
      symbol_table = CASE
        WHEN excluded.position_heard_at IS NOT NULL AND (
          aprs_stations.position_heard_at IS NULL OR excluded.position_heard_at >= aprs_stations.position_heard_at
        ) THEN excluded.symbol_table
        ELSE aprs_stations.symbol_table
      END,
      symbol_code = CASE
        WHEN excluded.position_heard_at IS NOT NULL AND (
          aprs_stations.position_heard_at IS NULL OR excluded.position_heard_at >= aprs_stations.position_heard_at
        ) THEN excluded.symbol_code
        ELSE aprs_stations.symbol_code
      END,
      comment = CASE
        WHEN excluded.comment_heard_at IS NOT NULL AND (
          aprs_stations.comment_heard_at IS NULL OR excluded.comment_heard_at >= aprs_stations.comment_heard_at
        ) THEN excluded.comment
        ELSE aprs_stations.comment
      END,
      comment_heard_at = CASE
        WHEN excluded.comment_heard_at IS NULL THEN aprs_stations.comment_heard_at
        WHEN aprs_stations.comment_heard_at IS NULL THEN excluded.comment_heard_at
        ELSE MAX(aprs_stations.comment_heard_at, excluded.comment_heard_at)
      END,
      last_path = CASE
        WHEN excluded.last_heard_at >= aprs_stations.last_heard_at THEN excluded.last_path
        ELSE aprs_stations.last_path
      END,
      last_raw = CASE
        WHEN excluded.last_heard_at >= aprs_stations.last_heard_at THEN excluded.last_raw
        ELSE aprs_stations.last_raw
      END,
      extras = CASE
        WHEN excluded.last_heard_at >= aprs_stations.last_heard_at THEN excluded.extras
        ELSE aprs_stations.extras
      END,
      updated_at = excluded.updated_at`,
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

export function countAprsStationsBeforeCutoff(cutoffMs: number): number {
  return aprsSharedStationList.filter((station) => {
    const heard = isoToMs(station.lastHeardAt);

    return heard !== null && heard < cutoffMs;
  }).length;
}

export function cutoffMsForSettings(settings: AprsStationSettings, nowMs: number = Date.now()): number {
  return nowMs - settings.expireDays * MS_PER_DAY;
}

async function newestLastHeardInDatabase(): Promise<number | undefined> {
  const database = await getStationLogDatabase();
  const rows = await database.select<{ max_last: number | null }[]>(
    'SELECT MAX(last_heard_at) AS max_last FROM aprs_stations',
  );

  const value = rows[0]?.max_last;

  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

async function enforceDatabaseCap(database: Awaited<ReturnType<typeof getStationLogDatabase>>): Promise<string[]> {
  const counts = await database.select<Array<{ count: number }>>('SELECT COUNT(*) AS count FROM aprs_stations');
  const total = counts[0]?.count ?? 0;
  const excess = total - APRS_STATION_LIMIT;

  if (excess <= 0) {
    return [];
  }

  const rows = await database.select<Array<{ callsign: string }>>(
    'SELECT callsign FROM aprs_stations ORDER BY last_heard_at ASC LIMIT ?',
    [excess],
  );
  const callsigns = rows.map((row) => row.callsign);

  if (callsigns.length === 0) {
    return [];
  }

  const placeholders = callsigns.map(() => '?').join(',');
  await database.execute(`DELETE FROM aprs_stations WHERE callsign IN (${placeholders})`, callsigns);

  return callsigns;
}

export async function sweepAprsStations(settings: AprsStationSettings, nowMs: number = Date.now()): Promise<string[]> {
  const removed: string[] = [];

  if (!persistenceEnabled) {
    return removed;
  }

  if (!settings.expireEnabled) {
    return removed;
  }

  const database = await getStationLogDatabase();
  const newest = await newestLastHeardInDatabase();

  if (newest !== undefined && nowMs < newest) {
    return removed;
  }

  const cutoff = cutoffMsForSettings(settings, nowMs);
  const expired = await database.select<Array<{ callsign: string }>>(
    'SELECT callsign FROM aprs_stations WHERE last_heard_at < ?',
    [cutoff],
  );
  const expiredCalls = expired.map((row) => row.callsign);

  if (expiredCalls.length > 0) {
    const placeholders = expiredCalls.map(() => '?').join(',');
    await database.execute(`DELETE FROM aprs_stations WHERE callsign IN (${placeholders})`, expiredCalls);
    removed.push(...expiredCalls);
  }

  removed.push(...await enforceDatabaseCap(database));

  if (removed.length > 0) {
    removeAprsSharedStations([...new Set(removed)]);
  }

  return [...new Set(removed)];
}

export async function loadAprsStationsFromDatabase(): Promise<void> {
  if (!persistenceEnabled) {
    return;
  }

  const database = await getStationLogDatabase();
  const rows = await database.select<AprsStationRow[]>(
    `SELECT * FROM aprs_stations ORDER BY last_heard_at DESC LIMIT ?`,
    [APRS_STATION_LIMIT],
  );
  const stations = rows.map((row) => aprsRowToStation(row)).filter((station): station is AprsStation => station !== undefined);
  replaceAprsSharedStations(stations);
}

export function markAprsStationDirty(station: AprsStation): void {
  if (!persistenceEnabled) {
    return;
  }

  dirty.set(station.callsign, { ...station });
  scheduleAprsStationFlush();
}

export function scheduleAprsStationFlush(): void {
  if (!persistenceEnabled || flushTimer !== undefined) {
    return;
  }

  flushTimer = setTimeout(() => {
    flushTimer = undefined;
    void flushAprsStationWrites();
  }, APRS_STATION_FLUSH_MS);
}

export async function flushAprsStationWrites(): Promise<void> {
  if (!persistenceEnabled || dirty.size === 0) {
    return;
  }

  if (flushInFlight) {
    scheduleAprsStationFlush();
    return;
  }

  const batch = [...dirty.values()].slice(0, APRS_STATION_FLUSH_BATCH);

  for (const station of batch) {
    dirty.delete(station.callsign);
  }

  const statements = batch.map((station) => upsertStatement(aprsStationToRow(station)));

  flushInFlight = (async () => {
    try {
      await commitSqlTransaction(statements);
    } catch (cause) {
      for (const station of batch) {
        dirty.set(station.callsign, station);
      }

      const now = Date.now();

      if (now - lastFlushErrorLoggedAt >= 60_000) {
        lastFlushErrorLoggedAt = now;
        console.warn('Could not save APRS stations', cause);
      }

      throw cause;
    } finally {
      flushInFlight = undefined;
    }
  })();

  try {
    await flushInFlight;
  } catch {
    scheduleAprsStationFlush();
    return;
  }

  if (dirty.size > 0) {
    scheduleAprsStationFlush();
  }
}

export async function clearSavedAprsStations(): Promise<void> {
  dirty.clear();

  if (persistenceEnabled) {
    const database = await getStationLogDatabase();
    await database.execute('DELETE FROM aprs_stations');
  }

  clearAprsSharedStations();
}

export async function countSavedAprsStations(): Promise<number> {
  if (!persistenceEnabled) {
    return aprsSharedStationList.length;
  }

  const database = await getStationLogDatabase();
  const rows = await database.select<Array<{ count: number }>>('SELECT COUNT(*) AS count FROM aprs_stations');

  return rows[0]?.count ?? 0;
}

export async function initAprsStationPersistence(): Promise<void> {
  if (!isTauriRuntime()) {
    persistenceEnabled = false;
    return;
  }

  try {
    persistenceEnabled = true;
    const settings = readAprsStationSettings(typeof localStorage === 'undefined' ? { getItem: () => null, setItem: () => {} } : localStorage);
    await sweepAprsStations(settings);
    await loadAprsStationsFromDatabase();

    if (expireTimer === undefined) {
      expireTimer = setInterval(() => {
        const current = readAprsStationSettings(typeof localStorage === 'undefined' ? { getItem: () => null, setItem: () => {} } : localStorage);
        void sweepAprsStations(current);
      }, 3_600_000);
    }
  } catch (cause) {
    persistenceEnabled = false;
    console.warn('APRS station persistence is unavailable', cause);
  }
}

export async function applyAprsStationSettingsChange(settings: AprsStationSettings): Promise<void> {
  if (!persistenceEnabled) {
    return;
  }

  await sweepAprsStations(settings);
}

export function aprsStationPersistenceReady(): boolean {
  return persistenceEnabled;
}

export async function shutdownAprsStationPersistence(): Promise<void> {
  if (flushTimer !== undefined) {
    clearTimeout(flushTimer);
    flushTimer = undefined;
  }

  await flushAprsStationWrites();
}