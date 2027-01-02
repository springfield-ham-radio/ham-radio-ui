import { aprsCallsignsMatch } from '~/utils/aprs-my-call';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import {
  aprsSharedStationList,
  clearAprsSharedStations,
  notifyAprsSavedStationCountChanged,
  pruneAprsSharedStationsOlderThan,
  replaceAprsSharedStations,
} from '~/utils/aprs-shared-stations';
import {
  aprsRowToStation,
  aprsStationUpsertStatement,
  isoToMs,
  type AprsStationRow,
} from '~/utils/aprs-station-rows';
import { readAprsStationSettings, type AprsStationSettings } from '~/utils/aprs-station-settings';
import { APRS_STATION_LIMIT, type AprsStation } from '~/utils/aprs-stations';
import { commitSqlTransaction } from '~/utils/sql-transaction';
import { getStationLogDatabase } from '~/utils/station-log-db';

export const APRS_STATION_FLUSH_MS = 5_000;
export const APRS_STATION_FLUSH_BATCH = 200;
const MS_PER_DAY = 86_400_000;
const SHUTDOWN_FLUSH_LIMIT_MS = 2_000;
const SHUTDOWN_FLUSH_MAX_ATTEMPTS = 20;
const BROWSER_STORAGE = { getItem: () => null, setItem: () => {} };

let persistenceEnabled = false;
const dirty = new Map<string, AprsStation>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let flushInFlight: Promise<boolean> | undefined;
let lastFlushErrorLoggedAt = 0;
let expireTimer: ReturnType<typeof setInterval> | undefined;

export function countAprsStationsBeforeCutoff(cutoffMs: number): number {
  return aprsSharedStationList.filter((station) => {
    const heard = isoToMs(station.lastHeardAt);
    return heard !== null && heard < cutoffMs;
  }).length;
}

export function cutoffMsForSettings(settings: AprsStationSettings, nowMs = Date.now()): number {
  return nowMs - settings.expireDays * MS_PER_DAY;
}

async function enforceDatabaseCap(database: Awaited<ReturnType<typeof getStationLogDatabase>>): Promise<void> {
  await database.execute(
    `DELETE FROM aprs_stations WHERE callsign NOT IN (
      SELECT callsign FROM aprs_stations ORDER BY last_heard_at DESC LIMIT ?
    )`,
    [APRS_STATION_LIMIT],
  );
}

export async function sweepAprsStations(settings: AprsStationSettings, nowMs = Date.now()): Promise<void> {
  if (!persistenceEnabled) return;
  await flushAprsStationWrites();
  const database = await getStationLogDatabase();
  if (settings.expireEnabled) {
    const rows = await database.select<{ max_last: number | null }[]>('SELECT MAX(last_heard_at) AS max_last FROM aprs_stations');
    const newest = rows[0]?.max_last;
    if (typeof newest !== 'number' || !Number.isFinite(newest) || nowMs >= newest) {
      const cutoff = cutoffMsForSettings(settings, nowMs);
      await database.execute('DELETE FROM aprs_stations WHERE last_heard_at < ?', [cutoff]);
      pruneAprsSharedStationsOlderThan(cutoff);
    }
  }
  await enforceDatabaseCap(database);
  notifyAprsSavedStationCountChanged();
}

export async function loadAprsStationsFromDatabase(): Promise<void> {
  if (!persistenceEnabled) return;
  const database = await getStationLogDatabase();
  const rows = await database.select<AprsStationRow[]>(
    'SELECT * FROM aprs_stations ORDER BY last_heard_at DESC LIMIT ?',
    [APRS_STATION_LIMIT],
  );
  replaceAprsSharedStations(rows.map(aprsRowToStation).filter((station): station is AprsStation => station !== undefined));
}

function queueFlushLater(): void {
  if (!persistenceEnabled || flushTimer !== undefined) return;
  flushTimer = setTimeout(() => {
    flushTimer = undefined;
    void flushAprsStationWrites().catch(() => {});
  }, APRS_STATION_FLUSH_MS);
}

export function markAprsStationDirty(station: AprsStation): void {
  if (!persistenceEnabled) return;
  dirty.set(station.callsign, { ...station });
  queueFlushLater();
}

export function markHeardAprsStationForPersistence(myCall: string | undefined, station: AprsStation): void {
  if (!station.object && myCall && aprsCallsignsMatch(station.callsign, myCall)) {
    return;
  }

  markAprsStationDirty(station);
}

export async function deleteAprsStationRow(key: string): Promise<void> {
  dirty.delete(key);

  if (!persistenceEnabled) {
    return;
  }

  await (await getStationLogDatabase()).execute('DELETE FROM aprs_stations WHERE callsign = ?', [key]);
  notifyAprsSavedStationCountChanged();
}

function logFlushFailure(cause: unknown): void {
  const now = Date.now();
  if (now - lastFlushErrorLoggedAt < 60_000) return;
  lastFlushErrorLoggedAt = now;
  console.warn('Could not save APRS stations', cause);
}

async function flushOneBatch(forShutdown = false): Promise<boolean> {
  if (!persistenceEnabled || dirty.size === 0) return false;
  const batch = [...dirty.values()].slice(0, APRS_STATION_FLUSH_BATCH);
  for (const station of batch) dirty.delete(station.callsign);
  try {
    await commitSqlTransaction(batch.map((station) => aprsStationUpsertStatement(station)));
    notifyAprsSavedStationCountChanged();
    return dirty.size > 0;
  } catch (cause) {
    for (const station of batch) {
      if (!dirty.has(station.callsign)) dirty.set(station.callsign, station);
    }
    if (forShutdown) return false;
    logFlushFailure(cause);
    queueFlushLater();
    throw cause;
  }
}

async function awaitInFlightFlush(forShutdown: boolean): Promise<void> {
  if (!flushInFlight) {
    return;
  }

  try {
    await flushInFlight;
  } catch (cause) {
    if (!forShutdown) {
      throw cause;
    }
  }
}

async function runFlushAprsStationWrites(forShutdown: boolean): Promise<void> {
  await awaitInFlightFlush(forShutdown);

  while (dirty.size > 0) {
    flushInFlight = flushOneBatch(forShutdown).finally(() => {
      flushInFlight = undefined;
    });

    if (!(await flushInFlight)) {
      break;
    }
  }
}

export async function flushAprsStationWrites(options?: { forShutdown?: boolean }): Promise<void> {
  const forShutdown = options?.forShutdown === true;

  if (forShutdown) {
    try {
      await runFlushAprsStationWrites(true);
    } catch {
      // Best effort during shutdown; errors are handled by the caller.
    }

    return;
  }

  await runFlushAprsStationWrites(false);
}

export async function flushAprsStationWritesBestEffort(): Promise<void> {
  try {
    await flushAprsStationWrites();
  } catch (cause) {
    logFlushFailure(cause);
  }
}

export async function clearSavedAprsStations(): Promise<void> {
  await flushAprsStationWrites();

  if (persistenceEnabled) {
    await (await getStationLogDatabase()).execute('DELETE FROM aprs_stations');
  }

  dirty.clear();

  if (flushTimer !== undefined) {
    clearTimeout(flushTimer);
    flushTimer = undefined;
  }

  clearAprsSharedStations();
  notifyAprsSavedStationCountChanged();
}

export async function countSavedAprsStations(): Promise<number> {
  if (!persistenceEnabled) return 0;
  const rows = await (await getStationLogDatabase()).select<Array<{ count: number }>>('SELECT COUNT(*) AS count FROM aprs_stations');
  return rows[0]?.count ?? 0;
}

function storage() {
  return typeof localStorage === 'undefined' ? BROWSER_STORAGE : localStorage;
}

export async function initAprsStationPersistence(): Promise<void> {
  if (!isTauriRuntime()) {
    persistenceEnabled = false;
    return;
  }
  try {
    persistenceEnabled = true;
    await sweepAprsStations(readAprsStationSettings(storage()));
    await loadAprsStationsFromDatabase();
    if (expireTimer === undefined) {
      expireTimer = setInterval(() => {
        void sweepAprsStations(readAprsStationSettings(storage())).catch((cause) => {
          console.warn('APRS station sweep failed', cause);
        });
      }, 3_600_000);
    }
  } catch (cause) {
    persistenceEnabled = false;
    console.warn('APRS station persistence is unavailable', cause);
  }
}

export async function applyAprsStationSettingsChange(settings: AprsStationSettings): Promise<void> {
  if (!persistenceEnabled) return;
  await sweepAprsStations(settings);
}

export async function shutdownAprsStationPersistence(): Promise<void> {
  let exitLogged = false;

  const logExitFailure = () => {
    if (exitLogged) {
      return;
    }

    exitLogged = true;
    console.warn('Could not save all APRS stations before exit');
  };

  try {
    if (flushTimer !== undefined) {
      clearTimeout(flushTimer);
      flushTimer = undefined;
    }

    await Promise.race([
      (async () => {
        let attempts = 0;

        while ((dirty.size > 0 || flushInFlight) && attempts < SHUTDOWN_FLUSH_MAX_ATTEMPTS) {
          attempts += 1;
          await flushAprsStationWrites({ forShutdown: true });

          if (dirty.size === 0 && !flushInFlight) {
            return;
          }
        }
      })(),
      new Promise<void>((resolve) => {
        setTimeout(resolve, SHUTDOWN_FLUSH_LIMIT_MS);
      }),
    ]);

    if (dirty.size > 0 || flushInFlight) {
      logExitFailure();
    }
  } catch {
    logExitFailure();
  }
}

export function __resetAprsStationPersistForTests(): void {
  persistenceEnabled = false;
  dirty.clear();
  flushInFlight = undefined;
  if (flushTimer !== undefined) {
    clearTimeout(flushTimer);
    flushTimer = undefined;
  }
  if (expireTimer !== undefined) {
    clearInterval(expireTimer);
    expireTimer = undefined;
  }
}

export function __setAprsStationPersistEnabledForTests(enabled: boolean): void {
  persistenceEnabled = enabled;
}

export function __aprsStationDirtySizeForTests(): number {
  return dirty.size;
}

export function __isAprsStationPersistenceEnabledForTests(): boolean {
  return persistenceEnabled;
}
