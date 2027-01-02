import { aprsStationHeardStatus, aprsStationPassesDirectOnlyFilter } from '~/utils/aprs-heard';
import type { AprsStation } from '~/utils/aprs-stations';

/** Legacy v1 key; removed after migration to {@link APRS_FILTER_STORAGE_KEY}. */
export const APRS_TYPE_FILTER_STORAGE_KEY = 'hbench.aprs.type-filters';

export const APRS_FILTER_STORAGE_KEY = 'hbench.aprs.filters';

export type AprsHeardFilter = 'any' | 'direct' | 'digi';

export type AprsLastHeardMs = number | null;

/** Default Last heard window: 24 hours (hides older entries in that view only). */
export const APRS_LAST_HEARD_DEFAULT_MS = 24 * 60 * 60 * 1000;

export const APRS_LAST_HEARD_MIN_MS = 60_000;

export const APRS_LAST_HEARD_MAX_MS = 365 * 24 * 60 * 60 * 1000;

export type AprsStationType = 'mobile' | 'fixed' | 'wx' | 'digi' | 'igate' | 'object' | 'other';

export const APRS_STATION_TYPES: readonly AprsStationType[] = [
  'mobile',
  'fixed',
  'wx',
  'digi',
  'igate',
  'object',
  'other',
] as const;

export const APRS_STATION_TYPE_LABEL: Record<AprsStationType, string> = {
  mobile: 'Mobile',
  fixed: 'Fixed',
  wx: 'WX',
  digi: 'Digipeater',
  igate: 'iGate',
  object: 'Objects',
  other: 'Other',
};

export interface AprsViewFilter {
  heard: AprsHeardFilter;
  hiddenTypes: AprsStationType[];
  lastHeardMs: AprsLastHeardMs;
}

export interface AprsCardFilters {
  list: AprsViewFilter;
  map: AprsViewFilter;
}

export interface AprsFilterStoreV2 {
  version: 2;
  byCard: Record<string, AprsCardFilters>;
}

/** @deprecated Use {@link DEFAULT_APRS_VIEW_FILTER} and v2 store. */
export interface AprsTypeFilterCardState {
  hiddenTypes: AprsStationType[];
  heard: AprsHeardFilter;
}

/** @deprecated Use {@link AprsFilterStoreV2}. */
export interface AprsTypeFilterStore {
  byCard: Record<string, AprsTypeFilterCardState>;
}

/** @deprecated Use {@link DEFAULT_APRS_VIEW_FILTER}. */
export const DEFAULT_APRS_TYPE_FILTER_CARD: AprsTypeFilterCardState = {
  hiddenTypes: [],
  heard: 'any',
};

const HEARD_VALUES: readonly AprsHeardFilter[] = ['any', 'direct', 'digi'];
const TYPE_SET = new Set<AprsStationType>(APRS_STATION_TYPES);

export function defaultAprsViewFilter(): AprsViewFilter {
  return {
    heard: 'any',
    hiddenTypes: [],
    lastHeardMs: APRS_LAST_HEARD_DEFAULT_MS,
  };
}

export function parseAprsHeardFilter(value: unknown): AprsHeardFilter {
  return HEARD_VALUES.includes(value as AprsHeardFilter) ? (value as AprsHeardFilter) : 'any';
}

function parseHeard(value: unknown): AprsHeardFilter {
  return parseAprsHeardFilter(value);
}

function parseHiddenTypes(value: unknown): AprsStationType[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const out: AprsStationType[] = [];

  for (const entry of value) {
    if (typeof entry === 'string' && TYPE_SET.has(entry as AprsStationType) && !out.includes(entry as AprsStationType)) {
      out.push(entry as AprsStationType);
    }
  }

  return out;
}

export function clampAprsLastHeardMs(value: number): number {
  if (!Number.isFinite(value)) {
    return APRS_LAST_HEARD_DEFAULT_MS;
  }

  const whole = Math.floor(value);

  if (whole < APRS_LAST_HEARD_MIN_MS) {
    return APRS_LAST_HEARD_MIN_MS;
  }

  if (whole > APRS_LAST_HEARD_MAX_MS) {
    return APRS_LAST_HEARD_MAX_MS;
  }

  return whole;
}

export function parseAprsLastHeardMs(value: unknown): AprsLastHeardMs {
  if (value === null) {
    return null;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return APRS_LAST_HEARD_DEFAULT_MS;
  }

  return clampAprsLastHeardMs(value);
}

function parseViewFilter(value: unknown): AprsViewFilter {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return defaultAprsViewFilter();
  }

  const record = value as { hiddenTypes?: unknown; heard?: unknown; lastHeardMs?: unknown };

  return {
    hiddenTypes: parseHiddenTypes(record.hiddenTypes),
    heard: parseHeard(record.heard),
    lastHeardMs: record.lastHeardMs === undefined
      ? APRS_LAST_HEARD_DEFAULT_MS
      : parseAprsLastHeardMs(record.lastHeardMs),
  };
}

function parseCardFilters(value: unknown): AprsCardFilters {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    const defaults = defaultAprsViewFilter();
    return { list: { ...defaults, hiddenTypes: [...defaults.hiddenTypes] }, map: { ...defaults, hiddenTypes: [...defaults.hiddenTypes] } };
  }

  const record = value as { list?: unknown; map?: unknown };
  const list = parseViewFilter(record.list);
  const map = parseViewFilter(record.map);

  return {
    list: { ...list, hiddenTypes: [...list.hiddenTypes] },
    map: { ...map, hiddenTypes: [...map.hiddenTypes] },
  };
}

/** @deprecated v1 card parser. */
function parseCardState(value: unknown): AprsTypeFilterCardState {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_APRS_TYPE_FILTER_CARD };
  }

  const record = value as { hiddenTypes?: unknown; heard?: unknown };

  return {
    hiddenTypes: parseHiddenTypes(record.hiddenTypes),
    heard: parseHeard(record.heard),
  };
}

export function parseAprsTypeFilterStore(raw: string | null): AprsTypeFilterStore {
  if (!raw) {
    return { byCard: {} };
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { byCard: {} };
    }

    const record = parsed as { byCard?: unknown };
    const byCard: Record<string, AprsTypeFilterCardState> = {};

    if (record.byCard !== null && typeof record.byCard === 'object' && !Array.isArray(record.byCard)) {
      for (const [cardId, state] of Object.entries(record.byCard)) {
        if (cardId.trim().length > 0) {
          byCard[cardId] = parseCardState(state);
        }
      }
    }

    return { byCard };
  } catch {
    return { byCard: {} };
  }
}

export function serializeAprsTypeFilterStore(store: AprsTypeFilterStore): string {
  const byCard: Record<string, AprsTypeFilterCardState> = {};

  for (const [cardId, state] of Object.entries(store.byCard)) {
    byCard[cardId] = {
      hiddenTypes: parseHiddenTypes(state.hiddenTypes),
      heard: parseHeard(state.heard),
    };
  }

  return JSON.stringify({ byCard });
}

export function parseAprsFilterStoreV2(raw: string | null): AprsFilterStoreV2 {
  if (!raw) {
    return { version: 2, byCard: {} };
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { version: 2, byCard: {} };
    }

    const record = parsed as { version?: unknown; byCard?: unknown };

    if (record.version !== 2) {
      return { version: 2, byCard: {} };
    }

    const byCard: Record<string, AprsCardFilters> = {};

    if (record.byCard !== null && typeof record.byCard === 'object' && !Array.isArray(record.byCard)) {
      for (const [cardId, state] of Object.entries(record.byCard)) {
        if (cardId.trim().length > 0) {
          byCard[cardId] = parseCardFilters(state);
        }
      }
    }

    return { version: 2, byCard };
  } catch {
    return { version: 2, byCard: {} };
  }
}

export function serializeAprsFilterStoreV2(store: AprsFilterStoreV2): string {
  const byCard: Record<string, AprsCardFilters> = {};

  for (const [cardId, card] of Object.entries(store.byCard)) {
    const list = parseViewFilter(card.list);
    const map = parseViewFilter(card.map);
    byCard[cardId] = {
      list: { ...list, hiddenTypes: [...list.hiddenTypes] },
      map: { ...map, hiddenTypes: [...map.hiddenTypes] },
    };
  }

  return JSON.stringify({ version: 2, byCard });
}

export function migrateAprsFilterStoreFromV1(storage: Storage): boolean {
  if (storage.getItem(APRS_FILTER_STORAGE_KEY)) {
    return false;
  }

  const legacyRaw = storage.getItem(APRS_TYPE_FILTER_STORAGE_KEY);

  if (!legacyRaw) {
    return false;
  }

  const legacy = parseAprsTypeFilterStore(legacyRaw);
  const byCard: AprsFilterStoreV2['byCard'] = {};

  for (const [cardId, state] of Object.entries(legacy.byCard)) {
    const migrated: AprsViewFilter = {
      heard: state.heard,
      hiddenTypes: [...state.hiddenTypes],
      lastHeardMs: APRS_LAST_HEARD_DEFAULT_MS,
    };

    byCard[cardId] = {
      list: { ...migrated, hiddenTypes: [...migrated.hiddenTypes] },
      map: { ...migrated, hiddenTypes: [...migrated.hiddenTypes] },
    };
  }

  storage.setItem(APRS_FILTER_STORAGE_KEY, serializeAprsFilterStoreV2({ version: 2, byCard }));
  storage.removeItem(APRS_TYPE_FILTER_STORAGE_KEY);
  return true;
}

export function readAprsFilterCardState(cardId: string | undefined, storage: Storage | null): AprsCardFilters {
  const defaults = defaultAprsViewFilter();
  const empty: AprsCardFilters = {
    list: { ...defaults, hiddenTypes: [] },
    map: { ...defaults, hiddenTypes: [] },
  };

  if (!cardId || !storage) {
    return empty;
  }

  migrateAprsFilterStoreFromV1(storage);
  const store = parseAprsFilterStoreV2(storage.getItem(APRS_FILTER_STORAGE_KEY));

  return store.byCard[cardId] ?? empty;
}

export function writeAprsFilterCardState(cardId: string, state: AprsCardFilters, storage: Storage): void {
  migrateAprsFilterStoreFromV1(storage);
  const store = parseAprsFilterStoreV2(storage.getItem(APRS_FILTER_STORAGE_KEY));

  store.byCard[cardId] = {
    list: parseViewFilter(state.list),
    map: parseViewFilter(state.map),
  };
  storage.setItem(APRS_FILTER_STORAGE_KEY, serializeAprsFilterStoreV2(store));
}

/** @deprecated Use {@link readAprsFilterCardState}. */
export function readAprsTypeFilterCardState(cardId: string | undefined, storage: Storage | null): AprsTypeFilterCardState {
  const card = readAprsFilterCardState(cardId, storage);

  return { hiddenTypes: [...card.list.hiddenTypes], heard: card.list.heard };
}

/** @deprecated Use {@link writeAprsFilterCardState}. */
export function writeAprsTypeFilterCardState(
  cardId: string,
  state: AprsTypeFilterCardState,
  storage: Storage,
): void {
  const existing = readAprsFilterCardState(cardId, storage);

  writeAprsFilterCardState(
    cardId,
    {
      list: { ...existing.list, hiddenTypes: [...state.hiddenTypes], heard: state.heard },
      map: { ...existing.map, hiddenTypes: [...state.hiddenTypes], heard: state.heard },
    },
    storage,
  );
}

export function parseAprsHiddenTypes(value: unknown): AprsStationType[] {
  return parseHiddenTypes(value);
}

export function aprsStationTypeVisible(type: AprsStationType, hiddenTypes: readonly AprsStationType[]): boolean {
  return !hiddenTypes.includes(type);
}

export function aprsStationPassesHeardFilter(
  station: AprsStation,
  heard: AprsHeardFilter,
  nowMs: number,
): boolean {
  if (heard === 'any') {
    return true;
  }

  const status = aprsStationHeardStatus(station, nowMs);

  if (status === undefined) {
    return false;
  }

  if (heard === 'direct') {
    return aprsStationPassesDirectOnlyFilter(station, nowMs);
  }

  return status === 'digipeated' || status === 'internet';
}

export function aprsStationTypeCounts(
  stations: readonly AprsStation[],
  typeOf: (station: AprsStation) => AprsStationType,
): Record<AprsStationType, number> {
  const counts = Object.fromEntries(APRS_STATION_TYPES.map((key) => [key, 0])) as Record<AprsStationType, number>;

  for (const station of stations) {
    counts[typeOf(station)] += 1;
  }

  return counts;
}
