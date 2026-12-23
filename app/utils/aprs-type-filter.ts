import { aprsStationHeardStatus, aprsStationPassesDirectOnlyFilter } from '~/utils/aprs-heard';
import type { AprsStation } from '~/utils/aprs-stations';

export const APRS_TYPE_FILTER_STORAGE_KEY = 'hbench.aprs.type-filters';

export type AprsHeardFilter = 'any' | 'direct' | 'digi';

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

export interface AprsTypeFilterCardState {
  hiddenTypes: AprsStationType[];
  heard: AprsHeardFilter;
}

export interface AprsTypeFilterStore {
  byCard: Record<string, AprsTypeFilterCardState>;
}

export const DEFAULT_APRS_TYPE_FILTER_CARD: AprsTypeFilterCardState = {
  hiddenTypes: [],
  heard: 'any',
};

const HEARD_VALUES: readonly AprsHeardFilter[] = ['any', 'direct', 'digi'];
const TYPE_SET = new Set<AprsStationType>(APRS_STATION_TYPES);

function parseHeard(value: unknown): AprsHeardFilter {
  return HEARD_VALUES.includes(value as AprsHeardFilter) ? (value as AprsHeardFilter) : 'any';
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

export function readAprsTypeFilterCardState(cardId: string | undefined, storage: Storage | null): AprsTypeFilterCardState {
  if (!cardId || !storage) {
    return { ...DEFAULT_APRS_TYPE_FILTER_CARD };
  }

  const store = parseAprsTypeFilterStore(storage.getItem(APRS_TYPE_FILTER_STORAGE_KEY));

  return store.byCard[cardId] ?? { ...DEFAULT_APRS_TYPE_FILTER_CARD };
}

export function writeAprsTypeFilterCardState(
  cardId: string,
  state: AprsTypeFilterCardState,
  storage: Storage,
): void {
  const store = parseAprsTypeFilterStore(storage.getItem(APRS_TYPE_FILTER_STORAGE_KEY));

  store.byCard[cardId] = {
    hiddenTypes: parseHiddenTypes(state.hiddenTypes),
    heard: parseHeard(state.heard),
  };
  storage.setItem(APRS_TYPE_FILTER_STORAGE_KEY, serializeAprsTypeFilterStore(store));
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

  if (heard === 'direct') {
    return aprsStationPassesDirectOnlyFilter(station, nowMs);
  }

  return aprsStationHeardStatus(station, nowMs) === 'digipeated';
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