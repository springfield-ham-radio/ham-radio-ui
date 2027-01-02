import { createRequire } from 'node:module';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import {
  aprsSharedStationByCall,
  aprsSharedStationList,
  clearAprsSharedStations,
} from '~/utils/aprs-shared-stations';
import {
  __aprsStationDirtySizeForTests,
  __isAprsStationPersistenceEnabledForTests,
  __resetAprsStationPersistForTests,
  __setAprsStationPersistEnabledForTests,
  initAprsStationPersistence,
  markHeardAprsStationForPersistence,
  clearSavedAprsStations,
  countAprsStationsBeforeCutoff,
  cutoffMsForSettings,
  flushAprsStationWrites,
  loadAprsStationsFromDatabase,
  markAprsStationDirty,
  shutdownAprsStationPersistence,
  sweepAprsStations,
} from '~/utils/aprs-station-persist';
import {
  aprsRowToStation,
  aprsStationToRow,
  buildAprsStationUpsertSql,
} from '~/utils/aprs-station-rows';
import { createAprsFoldState, foldAprsLine, type AprsStation } from '~/utils/aprs-stations';
import { createAprsReceiveSession } from '~/utils/aprs-session';
import { createAprsSessionFoldState, subscribeAprsSharedStations } from '~/utils/aprs-shared-stations';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      run: (...args: unknown[]) => void;
      all: (...args: unknown[]) => Array<Record<string, unknown>>;
      get: (...args: unknown[]) => Record<string, unknown> | undefined;
    };
  };
};

const commitSqlTransaction = vi.fn<() => Promise<void>>();
const getStationLogDatabase = vi.fn();

vi.mock('~/utils/sql-transaction', () => ({
  commitSqlTransaction: (...args: unknown[]) => commitSqlTransaction(...args),
}));

vi.mock('~/utils/station-log-db', () => ({
  getStationLogDatabase: (...args: unknown[]) => getStationLogDatabase(...args),
}));

vi.mock('~/utils/radio-memory-file-io', () => ({
  isTauriRuntime: () => true,
}));

function station(call: string, lastHeardAt: string): AprsStation {
  const packet = decodeAprsMonitorLine(`${call}>APRS:>status`);
  return {
    callsign: call,
    packetCount: 1,
    lastHeardAt,
    firstHeardAt: lastHeardAt,
    lastPacket: packet,
  };
}

function mockDatabase() {
  const execute = vi.fn(async () => undefined);
  const select = vi.fn(async () => []);
  getStationLogDatabase.mockResolvedValue({ execute, select });
  return { execute, select };
}

describe('APRS station persistence', () => {
  beforeEach(() => {
    __resetAprsStationPersistForTests();
    clearAprsSharedStations();
    commitSqlTransaction.mockReset();
    commitSqlTransaction.mockResolvedValue(undefined);
    getStationLogDatabase.mockReset();
  });

  afterEach(() => {
    __resetAprsStationPersistForTests();
  });

  it('roundtrips core fields through SQLite rows', () => {
    const line = 'N0CALL>APRS:!4903.50N/07201.75W-Test';
    const packet = decodeAprsMonitorLine(line);
    const row = aprsStationToRow({
      callsign: 'N0CALL',
      packetCount: 2,
      firstHeardAt: '2026-01-01T00:00:00.000Z',
      lastHeardAt: '2026-01-02T00:00:00.000Z',
      lastHeardDirectAt: '2026-01-02T00:00:00.000Z',
      position: packet.position ? { value: packet.position, heardAt: '2026-01-02T00:00:00.000Z' } : undefined,
      comment: { value: 'Test', heardAt: '2026-01-02T00:00:00.000Z' },
      statusText: { value: 'mobile', heardAt: '2026-01-02T00:00:00.000Z' },
      lastPacket: packet,
    });
    const loaded = aprsRowToStation(row);

    expect(loaded?.position?.value.label).toContain('49° 03.50′ N');
    expect(loaded?.message).toBeUndefined();
  });

  it('counts stations before a cutoff from the shared list', () => {
    const state = createAprsSessionFoldState();
    foldAprsLine(state, 'old', decodeAprsMonitorLine('OLD>APRS:>status'), '2026-01-01T00:00:00.000Z');
    foldAprsLine(state, 'new', decodeAprsMonitorLine('NEW>APRS:>status'), '2026-01-10T00:00:00.000Z');
    const cutoff = cutoffMsForSettings({ expireEnabled: true, expireDays: 5 }, Date.parse('2026-01-10T00:00:00.000Z'));

    expect(countAprsStationsBeforeCutoff(cutoff)).toBe(1);
  });

  it('moves the touched station to the front using stationByCall', () => {
    const state = createAprsFoldState();
    foldAprsLine(state, 'A', decodeAprsMonitorLine('A>APRS:>one'), '2026-01-01T00:00:01.000Z');
    foldAprsLine(state, 'B', decodeAprsMonitorLine('B>APRS:>two'), '2026-01-01T00:00:02.000Z');
    const touched = foldAprsLine(state, 'A', decodeAprsMonitorLine('A>APRS:>three'), '2026-01-01T00:00:03.000Z');

    expect(touched.heard[0]?.callsign).toBe('A');
    expect(state.stations[0]?.callsign).toBe('A');
    expect(state.stationByCall.get('A')).toBe(state.stations[0]);
  });

  it('notifies shared consumers once per session publish batch', () => {
    let notices = 0;
    const unsubscribe = subscribeAprsSharedStations(() => {
      notices += 1;
    });
    const session = createAprsReceiveSession(() => '2026-01-01T00:00:00.000Z', { foldState: createAprsSessionFoldState() });
    session.receiveText('N0CALL>APRS:>a\nN0CALL>APRS:>b\n');
    unsubscribe();

    expect(notices).toBe(1);
    expect(aprsSharedStationList).toHaveLength(1);
  });

  it('sweeps expired rows, prunes memory, and enforces the cap even when expiry is off', async () => {
    __setAprsStationPersistEnabledForTests(true);
    const { execute, select } = mockDatabase();
    select.mockResolvedValueOnce([{ max_last: Date.parse('2026-01-10T00:00:00.000Z') }]);
    aprsSharedStationList.push(station('OLD', '2026-01-01T00:00:00.000Z'));
    aprsSharedStationByCall.set('OLD', aprsSharedStationList[0]!);

    await sweepAprsStations({ expireEnabled: true, expireDays: 5 }, Date.parse('2026-01-10T00:00:00.000Z'));

    expect(execute).toHaveBeenCalledWith('DELETE FROM aprs_stations WHERE last_heard_at < ?', [expect.any(Number)]);
    expect(aprsSharedStationList).toHaveLength(0);
    expect(execute).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM aprs_stations WHERE callsign NOT IN'), [2000]);

    execute.mockClear();
    select.mockResolvedValue([]);

    await sweepAprsStations({ expireEnabled: false, expireDays: 15 });

    expect(execute).not.toHaveBeenCalledWith('DELETE FROM aprs_stations WHERE last_heard_at < ?', expect.anything());
    expect(execute).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM aprs_stations WHERE callsign NOT IN'), [2000]);
  });

  it('skips expiry delete when the clock is behind the newest row but still enforces the cap', async () => {
    __setAprsStationPersistEnabledForTests(true);
    const { execute, select } = mockDatabase();
    select.mockResolvedValueOnce([{ max_last: Date.parse('2026-01-10T00:00:00.000Z') }]);

    await sweepAprsStations({ expireEnabled: true, expireDays: 5 }, Date.parse('2026-01-01T00:00:00.000Z'));

    expect(execute).not.toHaveBeenCalledWith('DELETE FROM aprs_stations WHERE last_heard_at < ?', expect.anything());
    expect(execute).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM aprs_stations WHERE callsign NOT IN'), [2000]);
  });

  it('does not enqueue persistence for your own callsign', () => {
    __setAprsStationPersistEnabledForTests(true);
    mockDatabase();

    markHeardAprsStationForPersistence('KF5UFJ', station('KF5UFJ-0', '2026-01-01T00:00:00.000Z'));
    expect(__aprsStationDirtySizeForTests()).toBe(0);

    markHeardAprsStationForPersistence('KF5UFJ', station('KF5UFJ-1', '2026-01-01T00:00:00.000Z'));
    expect(__aprsStationDirtySizeForTests()).toBe(1);

    markHeardAprsStationForPersistence('KF5UFJ', station('W1AW-1', '2026-01-01T00:00:00.000Z'));
    expect(__aprsStationDirtySizeForTests()).toBe(2);
  });

  it('disables persistence when the database cannot be opened at startup', async () => {
    getStationLogDatabase.mockRejectedValueOnce(new Error('no database'));
    await initAprsStationPersistence();

    expect(__isAprsStationPersistenceEnabledForTests()).toBe(false);
    markHeardAprsStationForPersistence(undefined, station('N0CALL', '2026-01-01T00:00:00.000Z'));
    expect(__aprsStationDirtySizeForTests()).toBe(0);
  });

  it('loads rows newest first up to the limit', async () => {
    __setAprsStationPersistEnabledForTests(true);
    const { select } = mockDatabase();
    const row = aprsStationToRow(station('N0CALL', '2026-01-02T00:00:00.000Z'));
    select.mockResolvedValueOnce([row]);

    await loadAprsStationsFromDatabase();

    expect(select).toHaveBeenCalledWith(expect.stringContaining('ORDER BY last_heard_at DESC LIMIT ?'), [2000]);
    expect(aprsSharedStationList[0]?.callsign).toBe('N0CALL');
  });

  it('coalesces dirty rows, flushes in batches, and retries without overwriting newer dirty data', async () => {
    __setAprsStationPersistEnabledForTests(true);
    mockDatabase();
    markAprsStationDirty(station('A', '2026-01-01T00:00:00.000Z'));
    markAprsStationDirty(station('A', '2026-01-02T00:00:00.000Z'));
    commitSqlTransaction.mockRejectedValueOnce(new Error('locked'));

    await flushAprsStationWrites().catch(() => undefined);
    markAprsStationDirty(station('A', '2026-01-03T00:00:00.000Z'));
    commitSqlTransaction.mockResolvedValueOnce(undefined);

    await flushAprsStationWrites();

    expect(commitSqlTransaction).toHaveBeenCalledTimes(2);
    expect(__aprsStationDirtySizeForTests()).toBe(0);
  });

  it('shutdown resolves when a background flush rejects', async () => {
    __setAprsStationPersistEnabledForTests(true);
    mockDatabase();
    let rejectBatch!: (cause: Error) => void;
    const batchPromise = new Promise<void>((_, reject) => {
      rejectBatch = reject;
    });
    commitSqlTransaction.mockImplementation(() => batchPromise);
    markAprsStationDirty(station('N0CALL', '2026-01-01T00:00:00.000Z'));

    const background = flushAprsStationWrites();
    await Promise.resolve();
    const shutdown = shutdownAprsStationPersistence();
    rejectBatch(new Error('background flush failed'));

    await expect(background).rejects.toThrow('background flush failed');
    await expect(shutdown).resolves.toBeUndefined();
  });

  it('shutdown resolves within about 2 seconds when commit never settles', async () => {
    vi.useFakeTimers();
    __setAprsStationPersistEnabledForTests(true);
    mockDatabase();
    commitSqlTransaction.mockImplementation(() => new Promise(() => {}));
    markAprsStationDirty(station('N0CALL', '2026-01-01T00:00:00.000Z'));

    const shutdown = shutdownAprsStationPersistence();
    await vi.advanceTimersByTimeAsync(2_100);
    await expect(shutdown).resolves.toBeUndefined();

    vi.useRealTimers();
  });

  it('shutdown resolves without throwing when every flush fails', async () => {
    __setAprsStationPersistEnabledForTests(true);
    mockDatabase();
    commitSqlTransaction.mockRejectedValue(new Error('disk full'));
    markAprsStationDirty(station('N0CALL', '2026-01-01T00:00:00.000Z'));

    await expect(shutdownAprsStationPersistence()).resolves.toBeUndefined();

    expect(__aprsStationDirtySizeForTests()).toBeGreaterThan(0);
  });

  it('drains a queue bigger than one batch on shutdown when the database works', async () => {
    __setAprsStationPersistEnabledForTests(true);
    mockDatabase();

    for (let index = 0; index < 205; index += 1) {
      markAprsStationDirty(station(`N${index}`, '2026-01-01T00:00:00.000Z'));
    }

    await shutdownAprsStationPersistence();

    expect(commitSqlTransaction.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(__aprsStationDirtySizeForTests()).toBe(0);
  });

  it('drops rows dirtied while DELETE is pending from memory and dirty', async () => {
    __setAprsStationPersistEnabledForTests(true);
    let finishDelete!: () => void;
    const deleteDone = new Promise<void>((resolve) => {
      finishDelete = resolve;
    });
    const { execute } = mockDatabase();
    execute.mockImplementation(async (sql: string) => {
      if (sql === 'DELETE FROM aprs_stations') {
        await deleteDone;
      }
    });
    markAprsStationDirty(station('KEPT', '2026-01-01T00:00:00.000Z'));
    const clearing = clearSavedAprsStations();
    await vi.waitUntil(() => execute.mock.calls.some((call) => call[0] === 'DELETE FROM aprs_stations'));
    markAprsStationDirty(station('LATE', '2026-01-02T00:00:00.000Z'));
    finishDelete();
    await clearing;

    expect(__aprsStationDirtySizeForTests()).toBe(0);
    expect(aprsSharedStationList).toHaveLength(0);
  });

  it('clears the database after flushing the queue', async () => {
    __setAprsStationPersistEnabledForTests(true);
    const { execute } = mockDatabase();
    markAprsStationDirty(station('N0CALL', '2026-01-01T00:00:00.000Z'));

    await clearSavedAprsStations();

    expect(execute).toHaveBeenCalledWith('DELETE FROM aprs_stations');
    expect(aprsSharedStationList).toHaveLength(0);
  });

  it('does not enqueue transmit-origin folds for persistence', () => {
    __setAprsStationPersistEnabledForTests(true);
    mockDatabase();
    const txState = createAprsFoldState();
    const folded = foldAprsLine(
      txState,
      'raw',
      { ...decodeAprsMonitorLine('KF5UFJ-1>APRS:>tx'), source: 'KF5UFJ-1' },
      '2026-01-01T00:00:00.000Z',
      { origin: 'transmitted' },
    );

    expect(folded.heard).toEqual([]);
    expect(__aprsStationDirtySizeForTests()).toBe(0);
  });

  it('merges upserts on sqlite with max heard times and newer-field guards', () => {
    const database = new DatabaseSync(':memory:');
    database.exec(`CREATE TABLE aprs_stations (
      callsign TEXT PRIMARY KEY NOT NULL,
      first_heard_at INTEGER NOT NULL,
      last_heard_at INTEGER NOT NULL,
      packet_count INTEGER NOT NULL DEFAULT 0,
      last_heard_direct_at INTEGER,
      last_heard_digi_at INTEGER,
      last_digipeater TEXT,
      last_heard_internet_at INTEGER,
      last_gate TEXT,
      latitude REAL,
      longitude REAL,
      position_heard_at INTEGER,
      symbol_table TEXT,
      symbol_code TEXT,
      comment TEXT,
      comment_heard_at INTEGER,
      last_path TEXT,
      last_raw TEXT,
      extras TEXT,
      updated_at INTEGER NOT NULL,
      entry_kind TEXT,
      object_name TEXT,
      sender TEXT
    );`);
    const withPosition = aprsStationToRow(station('N0CALL', '2026-01-02T00:00:00.000Z'));
    withPosition.latitude = 30;
    withPosition.longitude = -97;
    withPosition.position_heard_at = Date.parse('2026-01-02T00:00:00.000Z');
    withPosition.symbol_table = '/';
    withPosition.symbol_code = '-';
    withPosition.comment = 'old comment';
    withPosition.comment_heard_at = Date.parse('2026-01-02T00:00:00.000Z');
    runUpsertRow(database, withPosition);

    const statusOnly = aprsStationToRow(station('N0CALL', '2026-01-03T00:00:00.000Z'));
    statusOnly.latitude = null;
    statusOnly.longitude = null;
    statusOnly.position_heard_at = null;
    statusOnly.comment = null;
    statusOnly.comment_heard_at = null;
    runUpsertRow(database, statusOnly);

    const stored = database.prepare('SELECT * FROM aprs_stations WHERE callsign = ?').get('N0CALL') as AprsStationRowLike;

    expect(stored.last_heard_at).toBe(Date.parse('2026-01-03T00:00:00.000Z'));
    expect(stored.latitude).toBe(30);
    expect(stored.comment).toBe('old comment');
    expect(stored.last_heard_direct_at).toBeNull();
  });
});

function runUpsertRow(database: InstanceType<typeof DatabaseSync>, row: ReturnType<typeof aprsStationToRow>): void {
  database.prepare(buildAprsStationUpsertSql()).run(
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
    row.entry_kind,
    row.object_name,
    row.sender,
  );
}

interface AprsStationRowLike {
  last_heard_at: number;
  latitude: number | null;
  comment: string | null;
  last_heard_direct_at: number | null;
}
