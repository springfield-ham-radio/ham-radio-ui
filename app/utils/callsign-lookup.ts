import { ref, type Ref } from 'vue';
import { invoke } from '@tauri-apps/api/core';
import { fetchCallookLicense, type CallookLicenseType, type CallookResponse } from '~/utils/callook';
import {
  callsignNameCacheFresh,
  readCallsignNames,
  writeCallsignName,
  type CallsignNameKind,
  type CallsignNameRow,
  type CallsignNameSource,
} from '~/utils/callsign-names-db';
import { isUsLicenseCall, normalizeLicenseCall } from '~/utils/callsign-normalize';
import { readCallsignNamesSettings, type CallsignNamesSettings } from '~/utils/callsign-names-settings';
import { mixedCaseLookupName } from '~/utils/person-name';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

export type CallsignLookupSource = CallsignNameSource;

export interface CallsignNameEntry {
  key: string;
  name?: string;
  kind?: CallsignNameKind;
  city?: string;
  state?: string;
  source?: CallsignLookupSource;
  notFound?: boolean;
  pending?: boolean;
}

export interface HamqthLookupResult {
  status: 'found' | 'not_found' | 'unauthorized' | 'rate_limited' | 'error';
  name?: string;
  kind?: CallsignNameKind;
  city?: string;
  state?: string;
}

const REQUEST_TIMEOUT_MS = 8_000;
const MIN_SPACING_MS = 250;
const MAX_CONCURRENT = 2;
const MAX_PER_MINUTE = 20;
const BACKOFF_STEPS_MS = [1_000, 2_000, 5_000] as const;
const BACKOFF_CAP_MS = 15 * 60_000;
const CALLOOK_UPDATING_PAUSE_MS = 5 * 60_000;

const CITY_STATE_ZIP = /^(.+?),\s*([A-Za-z]{2})\s+\d{5}(?:-\d{4})?\s*$/;

interface SourceLimiter {
  inFlight: number;
  queue: Array<() => void>;
  timestamps: number[];
  backoffIndex: number;
  backoffUntil: number;
  updatingUntil: number;
}

export interface CallsignLookupEngine {
  entries: Ref<Map<string, CallsignNameEntry>>;
  hamqthUnauthorized: Ref<boolean>;
  requestVisible(calls: readonly string[], settings?: CallsignNamesSettings): void;
  entryFor(call: string): CallsignNameEntry | undefined;
  refresh(call: string, settings?: CallsignNamesSettings): Promise<void>;
  onSettingsChanged(settings: CallsignNamesSettings): void;
}

function callookKind(type?: CallookLicenseType | string): CallsignNameKind {
  return type === 'CLUB' ? 'club' : 'person';
}

function cityStateFromCallook(response: CallookResponse): { city?: string; state?: string } {
  const line2 = response.address?.line2?.trim();

  if (!line2) {
    return {};
  }

  const match = CITY_STATE_ZIP.exec(line2);

  if (!match) {
    return {};
  }

  return { city: match[1]!.trim(), state: match[2]!.toUpperCase() };
}

function entryFromRow(row: CallsignNameRow): CallsignNameEntry {
  return {
    key: row.callsign,
    name: row.notFound ? undefined : row.name ?? undefined,
    kind: row.kind ?? undefined,
    city: row.city ?? undefined,
    state: row.state ?? undefined,
    source: row.source,
    notFound: row.notFound,
  };
}

async function hamqthLookup(call: string): Promise<HamqthLookupResult> {
  if (!isTauriRuntime()) {
    return { status: 'error' };
  }

  try {
    return await invoke<HamqthLookupResult>('hamqth_lookup', { callsign: call });
  } catch {
    return { status: 'error' };
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const handle = window.setTimeout(() => reject(new Error('timeout')), timeoutMs);

    void promise
      .then((value) => {
        window.clearTimeout(handle);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(handle);
        reject(error);
      });
  });
}

function createLimiter(): SourceLimiter {
  return {
    inFlight: 0,
    queue: [],
    timestamps: [],
    backoffIndex: 0,
    backoffUntil: 0,
    updatingUntil: 0,
  };
}

export function createCallsignLookupEngine(storage: Storage = localStorage): CallsignLookupEngine {
  const entries = ref<Map<string, CallsignNameEntry>>(new Map());
  const hamqthUnauthorized = ref(false);
  const inflightKeys = new Set<string>();
  const lookupClaims = new Set<string>();
  const limiters: Record<CallsignLookupSource, SourceLimiter> = {
    callook: createLimiter(),
    hamqth: createLimiter(),
  };

  let settings = readCallsignNamesSettings(storage);
  let generation = 0;

  function setEntry(key: string, entry: CallsignNameEntry): void {
    const next = new Map(entries.value);
    next.set(key, entry);
    entries.value = next;
  }

  function pruneRateWindow(limiter: SourceLimiter, nowMs: number): void {
    limiter.timestamps = limiter.timestamps.filter((stamp) => nowMs - stamp < 60_000);
  }

  function canStart(limiter: SourceLimiter, nowMs: number): boolean {
    if (nowMs < limiter.backoffUntil || nowMs < limiter.updatingUntil) {
      return false;
    }

    pruneRateWindow(limiter, nowMs);

    return limiter.inFlight < MAX_CONCURRENT && limiter.timestamps.length < MAX_PER_MINUTE;
  }

  function pump(source: CallsignLookupSource): void {
    const limiter = limiters[source];

    const runQueue = (): void => {
      if (!settings.enabled) {
        limiter.queue = [];
        return;
      }

      while (limiter.queue.length > 0 && canStart(limiter, Date.now())) {
        const job = limiter.queue.shift();

        if (job) {
          job();
        }
      }
    };

    window.setTimeout(runQueue, MIN_SPACING_MS);
  }

  function enqueue(source: CallsignLookupSource, task: () => Promise<void>): void {
    const limiter = limiters[source];

    const run = (): void => {
      const nowMs = Date.now();

      if (!settings.enabled || !canStart(limiter, nowMs)) {
        limiter.queue.push(run);
        pump(source);
        return;
      }

      limiter.inFlight += 1;
      limiter.timestamps.push(nowMs);

      void task()
        .catch(() => {})
        .finally(() => {
          limiter.inFlight = Math.max(0, limiter.inFlight - 1);
          pump(source);
        });
    };

    limiter.queue.push(run);
    pump(source);
  }

  function noteBackoff(source: CallsignLookupSource): void {
    const limiter = limiters[source];
    const step = BACKOFF_STEPS_MS[Math.min(limiter.backoffIndex, BACKOFF_STEPS_MS.length - 1)] ?? BACKOFF_CAP_MS;
    limiter.backoffIndex = Math.min(limiter.backoffIndex + 1, BACKOFF_STEPS_MS.length);
    limiter.backoffUntil = Date.now() + Math.min(BACKOFF_CAP_MS, step);
  }

  function clearBackoff(source: CallsignLookupSource): void {
    const limiter = limiters[source];
    limiter.backoffIndex = 0;
    limiter.backoffUntil = 0;
  }

  async function persistRow(row: CallsignNameRow): Promise<void> {
    await writeCallsignName(row);
    setEntry(row.callsign, entryFromRow(row));
  }

  function routeSource(key: string): CallsignLookupSource | undefined {
    if (isUsLicenseCall(key)) {
      return 'callook';
    }

    if (settings.hamqth && isTauriRuntime()) {
      return 'hamqth';
    }

    return undefined;
  }

  async function runLookup(key: string, source: CallsignLookupSource, runGeneration: number): Promise<void> {
    try {
      if (source === 'callook') {
        const response = await withTimeout(fetchCallookLicense(key), REQUEST_TIMEOUT_MS);

        if (runGeneration !== generation) {
          return;
        }

        if (response.status === 'UPDATING') {
          limiters.callook.updatingUntil = Date.now() + CALLOOK_UPDATING_PAUSE_MS;
          return;
        }

        clearBackoff('callook');

        if (response.status === 'INVALID') {
          await persistRow({
            callsign: key,
            name: null,
            kind: null,
            city: null,
            state: null,
            source: 'callook',
            notFound: true,
            fetchedAt: Date.now(),
          });
          return;
        }

        if (response.status !== 'VALID') {
          return;
        }

        const { city, state } = cityStateFromCallook(response);
        const name = response.name ? mixedCaseLookupName(response.name) : undefined;

        await persistRow({
          callsign: key,
          name: name ?? null,
          kind: callookKind(response.type),
          city: city ?? null,
          state: state ?? null,
          source: 'callook',
          notFound: !name,
          fetchedAt: Date.now(),
        });
        return;
      }

      const result = await withTimeout(hamqthLookup(key), REQUEST_TIMEOUT_MS);

      if (runGeneration !== generation) {
        return;
      }

      if (result.status === 'unauthorized') {
        hamqthUnauthorized.value = true;
        return;
      }

      if (result.status === 'rate_limited') {
        noteBackoff('hamqth');
        return;
      }

      if (result.status === 'error') {
        noteBackoff('hamqth');
        return;
      }

      clearBackoff('hamqth');

      if (result.status === 'not_found') {
        await persistRow({
          callsign: key,
          name: null,
          kind: null,
          city: null,
          state: null,
          source: 'hamqth',
          notFound: true,
          fetchedAt: Date.now(),
        });
        return;
      }

      const name = result.name?.trim();

      await persistRow({
        callsign: key,
        name: name ?? null,
        kind: result.kind ?? 'person',
        city: result.city ?? null,
        state: result.state ?? null,
        source: 'hamqth',
        notFound: !name,
        fetchedAt: Date.now(),
      });
    } catch {
      noteBackoff(source);
    } finally {
      lookupClaims.delete(key);
      inflightKeys.delete(key);
      setEntry(key, { ...(entries.value.get(key) ?? { key }), pending: false });
    }
  }

  function scheduleLookup(key: string, runGeneration: number): void {
    if (inflightKeys.has(key)) {
      return;
    }

    const source = routeSource(key);

    if (!source) {
      lookupClaims.delete(key);
      return;
    }

    lookupClaims.add(key);
    inflightKeys.add(key);
    setEntry(key, { ...(entries.value.get(key) ?? { key }), pending: true });

    enqueue(source, () => runLookup(key, source, runGeneration));
  }

  async function syncCache(keys: readonly string[]): Promise<Map<string, CallsignNameRow>> {
    const rows = await readCallsignNames(keys);

    for (const key of keys) {
      const row = rows.get(key);

      if (row) {
        setEntry(key, {
          ...entryFromRow(row),
          pending: inflightKeys.has(key),
        });
      }
    }

    return rows;
  }

  function releaseLookupClaims(keys: readonly string[]): void {
    for (const key of keys) {
      lookupClaims.delete(key);
    }
  }

  function requestVisible(calls: readonly string[], nextSettings?: CallsignNamesSettings): void {
    settings = nextSettings ?? readCallsignNamesSettings(storage);

    if (!settings.enabled) {
      return;
    }

    const runGeneration = generation;
    const keys = [
      ...new Set(
        calls.flatMap((call) => {
          const key = normalizeLicenseCall(call);

          return key ? [key] : [];
        }),
      ),
    ].filter((key) => !lookupClaims.has(key) && !inflightKeys.has(key));

    if (keys.length === 0) {
      return;
    }

    for (const key of keys) {
      lookupClaims.add(key);
    }

    void syncCache(keys)
      .then((rows) => {
        if (runGeneration !== generation || !settings.enabled) {
          releaseLookupClaims(keys);
          return;
        }

        const nowMs = Date.now();

        for (const key of keys) {
          const row = rows.get(key);

          if (row && callsignNameCacheFresh(row, nowMs)) {
            lookupClaims.delete(key);
            continue;
          }

          if (!routeSource(key)) {
            lookupClaims.delete(key);
            continue;
          }

          scheduleLookup(key, runGeneration);
        }
      })
      .catch(() => {
        releaseLookupClaims(keys);
      });
  }

  function entryFor(call: string): CallsignNameEntry | undefined {
    const key = normalizeLicenseCall(call);

    if (!key) {
      return undefined;
    }

    return entries.value.get(key);
  }

  async function refresh(call: string, nextSettings?: CallsignNamesSettings): Promise<void> {
    settings = nextSettings ?? readCallsignNamesSettings(storage);

    const key = normalizeLicenseCall(call);

    if (!key || !settings.enabled) {
      return;
    }

    generation += 1;
    scheduleLookup(key, generation);
  }

  function onSettingsChanged(next: CallsignNamesSettings): void {
    settings = next;

    if (!next.enabled) {
      generation += 1;
      lookupClaims.clear();
      inflightKeys.clear();

      for (const source of Object.keys(limiters) as CallsignLookupSource[]) {
        limiters[source].queue = [];
      }
    }
  }

  return {
    entries,
    hamqthUnauthorized,
    requestVisible,
    entryFor,
    refresh,
    onSettingsChanged,
  };
}

export async function cacheCallookLicense(call: string, response: CallookResponse): Promise<void> {
  const key = normalizeLicenseCall(call);

  if (!key) {
    return;
  }

  if (response.status === 'INVALID') {
    await writeCallsignName({
      callsign: key,
      name: null,
      kind: null,
      city: null,
      state: null,
      source: 'callook',
      notFound: true,
      fetchedAt: Date.now(),
    });
    return;
  }

  if (response.status !== 'VALID') {
    return;
  }

  const { city, state } = cityStateFromCallook(response);
  const name = response.name ? mixedCaseLookupName(response.name) : undefined;

  await writeCallsignName({
    callsign: key,
    name: name ?? null,
    kind: callookKind(response.type),
    city: city ?? null,
    state: state ?? null,
    source: 'callook',
    notFound: !name,
    fetchedAt: Date.now(),
  });
}

export async function readCallsignNameFromCache(call: string): Promise<CallsignNameRow | undefined> {
  const key = normalizeLicenseCall(call);

  if (!key) {
    return undefined;
  }

  const rows = await readCallsignNames([key]);
  const row = rows.get(key);

  if (!row || row.notFound || !row.name?.trim()) {
    return undefined;
  }

  if (!callsignNameCacheFresh(row)) {
    return undefined;
  }

  return row;
}