import Database from '@tauri-apps/plugin-sql';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { STATION_LOG_DATABASE } from '~/utils/station-log-db';

export type CallsignNameSource = 'callook' | 'hamqth';
export type CallsignNameKind = 'person' | 'club';

export interface CallsignNameRow {
  callsign: string;
  name: string | null;
  kind: CallsignNameKind | null;
  city: string | null;
  state: string | null;
  source: CallsignNameSource;
  notFound: boolean;
  fetchedAt: number;
}

export const CALLSIGN_NAME_FOUND_TTL_MS = 30 * 86_400_000;
export const CALLSIGN_NAME_NOT_FOUND_TTL_MS = 7 * 86_400_000;

const memoryStore = new Map<string, CallsignNameRow>();

let databasePromise: Promise<Database> | undefined;

async function getDatabase(): Promise<Database> {
  if (!databasePromise) {
    databasePromise = Database.load(STATION_LOG_DATABASE);
  }

  return databasePromise;
}

function rowFromRecord(record: Record<string, unknown>): CallsignNameRow | undefined {
  const callsign = typeof record.callsign === 'string' ? record.callsign : undefined;

  if (!callsign) {
    return undefined;
  }

  const source = record.source === 'hamqth' ? 'hamqth' : record.source === 'callook' ? 'callook' : undefined;

  if (!source) {
    return undefined;
  }

  const kindRaw = record.kind;

  const kind =
    kindRaw === 'club' ? 'club' : kindRaw === 'person' ? 'person' : kindRaw === null || kindRaw === undefined ? null : null;

  const fetchedAt = Number(record.fetched_at);

  if (!Number.isFinite(fetchedAt)) {
    return undefined;
  }

  return {
    callsign,
    name: typeof record.name === 'string' ? record.name : record.name === null ? null : null,
    kind,
    city: typeof record.city === 'string' ? record.city : record.city === null ? null : null,
    state: typeof record.state === 'string' ? record.state : record.state === null ? null : null,
    source,
    notFound: Number(record.not_found) === 1,
    fetchedAt,
  };
}

export function callsignNameCacheFresh(row: CallsignNameRow, nowMs = Date.now()): boolean {
  const ttl = row.notFound ? CALLSIGN_NAME_NOT_FOUND_TTL_MS : CALLSIGN_NAME_FOUND_TTL_MS;

  return nowMs - row.fetchedAt <= ttl;
}

export async function readCallsignNames(keys: readonly string[]): Promise<Map<string, CallsignNameRow>> {
  const unique = [...new Set(keys.filter((key) => key.length > 0))];
  const result = new Map<string, CallsignNameRow>();

  if (unique.length === 0) {
    return result;
  }

  if (!isTauriRuntime()) {
    for (const key of unique) {
      const row = memoryStore.get(key);

      if (row) {
        result.set(key, row);
      }
    }

    return result;
  }

  const database = await getDatabase();
  const placeholders = unique.map(() => '?').join(', ');
  const rows = await database.select<Record<string, unknown>[]>(
    `SELECT callsign, name, kind, city, state, source, not_found, fetched_at FROM callsign_names WHERE callsign IN (${placeholders})`,
    unique,
  );

  for (const record of rows) {
    const row = rowFromRecord(record);

    if (row) {
      result.set(row.callsign, row);
    }
  }

  return result;
}

export async function writeCallsignName(row: CallsignNameRow): Promise<void> {
  if (!isTauriRuntime()) {
    memoryStore.set(row.callsign, row);
    return;
  }

  const database = await getDatabase();

  await database.execute(
    `INSERT INTO callsign_names (callsign, name, kind, city, state, source, not_found, fetched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(callsign) DO UPDATE SET
       name = excluded.name,
       kind = excluded.kind,
       city = excluded.city,
       state = excluded.state,
       source = excluded.source,
       not_found = excluded.not_found,
       fetched_at = excluded.fetched_at`,
    [
      row.callsign,
      row.name,
      row.kind,
      row.city,
      row.state,
      row.source,
      row.notFound ? 1 : 0,
      row.fetchedAt,
    ],
  );
}

export async function clearCallsignNames(): Promise<void> {
  memoryStore.clear();

  if (!isTauriRuntime()) {
    return;
  }

  const database = await getDatabase();
  await database.execute('DELETE FROM callsign_names');
}

export async function countCallsignNames(): Promise<number> {
  if (!isTauriRuntime()) {
    return memoryStore.size;
  }

  const database = await getDatabase();
  const rows = await database.select<{ count: number }[]>('SELECT COUNT(*) AS count FROM callsign_names');
  const count = rows[0]?.count;

  return typeof count === 'number' ? count : 0;
}

/** Test-only reset for the in-memory store. */
export function resetCallsignNamesMemoryStore(): void {
  memoryStore.clear();
}