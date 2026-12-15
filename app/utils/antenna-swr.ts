import { AMATEUR_BANDS } from '~/utils/amateur-bands';
import { parseFrequencyMHz } from '~/utils/channel-edit';

export const ANTENNA_SWR_STORAGE_KEY = 'ham-radio-antenna-swr';

const FREQ_MIN_MHZ = 0.1;
const FREQ_MAX_MHZ = 1300;
const SWR_MIN = 1;
const SWR_MAX = 99.9;
const CHART_Y_MAX = 10;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface SwrReading {
  freqMHz: number;
  swr: number;
}

export interface SwrSweep {
  id: string;
  antennaId: string;
  date: string;
  note?: string;
  readings: SwrReading[];
  createdAt: number;
  updatedAt: number;
}

export interface SwrStore {
  version: 1;
  sweeps: SwrSweep[];
}

export interface SwrChartScales {
  xMinMHz: number;
  xMaxMHz: number;
  yMin: number;
  yMax: number;
}

export function defaultSwrStore(): SwrStore {
  return { version: 1, sweeps: [] };
}

export function todayIsoDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function createSwrSweepId(now: number = Date.now()): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  return `swr-sweep-${now}`;
}

export function sortSwrReadings(readings: readonly SwrReading[]): SwrReading[] {
  return [...readings].sort((left, right) => left.freqMHz - right.freqMHz);
}

export function swrFrequencyFieldError(text: string): string | undefined {
  const hz = parseFrequencyMHz(text);

  if (hz === undefined) {
    return 'Enter a frequency in MHz';
  }

  const mhz = hz / 1_000_000;

  if (mhz < FREQ_MIN_MHZ || mhz > FREQ_MAX_MHZ) {
    return `Frequency must be ${FREQ_MIN_MHZ}–${FREQ_MAX_MHZ} MHz`;
  }

  return undefined;
}

export function freqMHzFromSwrField(text: string): number | undefined {
  if (swrFrequencyFieldError(text) !== undefined) {
    return undefined;
  }

  const hz = parseFrequencyMHz(text);
  return hz === undefined ? undefined : hz / 1_000_000;
}

export function swrValueFieldError(text: string): string | undefined {
  const trimmed = text.trim();

  if (!trimmed) {
    return 'Enter SWR';
  }

  const value = Number(trimmed);

  if (!Number.isFinite(value)) {
    return 'Enter a valid SWR';
  }

  if (value < SWR_MIN || value > SWR_MAX) {
    return `SWR must be ${SWR_MIN}–${SWR_MAX}`;
  }

  const decimals = trimmed.includes('.') ? (trimmed.split('.')[1]?.length ?? 0) : 0;

  if (decimals > 2) {
    return 'At most 2 decimal places';
  }

  return undefined;
}

export function parseSwrValue(text: string): number | undefined {
  if (swrValueFieldError(text) !== undefined) {
    return undefined;
  }

  return Math.round(Number(text.trim()) * 100) / 100;
}

export function swrDuplicateFrequencyError(
  freqMHz: number,
  readings: readonly SwrReading[],
  skipIndex?: number,
): string | undefined {
  const hz = Math.round(freqMHz * 1_000_000);

  for (let index = 0; index < readings.length; index += 1) {
    if (index === skipIndex) {
      continue;
    }

    if (Math.round(readings[index]!.freqMHz * 1_000_000) === hz) {
      return 'Duplicate frequency in this sweep';
    }
  }

  return undefined;
}

export function swrDateFieldError(text: string): string | undefined {
  const trimmed = text.trim();

  if (!DATE_RE.test(trimmed)) {
    return 'Use YYYY-MM-DD';
  }

  const [yearText, monthText, dayText] = trimmed.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year
    || parsed.getUTCMonth() + 1 !== month
    || parsed.getUTCDate() !== day
  ) {
    return 'Use YYYY-MM-DD';
  }

  return undefined;
}

export function swrSweepDeletePhrase(count: number): string {
  if (count <= 0) {
    return '';
  }

  return ` and its ${count} SWR sweep${count === 1 ? '' : 's'}`;
}

export function parseSwrStore(raw: string | null, validAntennaIds?: ReadonlySet<string>): SwrStore {
  const defaults = defaultSwrStore();

  if (!raw) {
    return defaults;
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaults;
    }

    const record = parsed as Record<string, unknown>;

    if (record.version !== 1) {
      return defaults;
    }

    const sweeps = parseSweepList(record.sweeps);
    const pruned =
      validAntennaIds === undefined
        ? sweeps
        : sweeps.filter((sweep) => validAntennaIds.has(sweep.antennaId));

    return { version: 1, sweeps: pruned };
  } catch {
    return defaults;
  }
}

export function serializeSwrStore(store: SwrStore): string {
  const sweeps = store.sweeps
    .map((sweep) => normalizeSweep(sweep))
    .filter((sweep): sweep is SwrSweep => sweep !== undefined);

  return JSON.stringify({ version: 1 as const, sweeps });
}

function swrStorageAvailable(): boolean {
  return typeof localStorage !== 'undefined';
}

export function readSwrStore(validAntennaIds?: ReadonlySet<string>): SwrStore {
  if (!swrStorageAvailable()) {
    return defaultSwrStore();
  }

  try {
    return parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY), validAntennaIds);
  } catch {
    return defaultSwrStore();
  }
}

export function writeSwrStore(store: SwrStore): void {
  if (!swrStorageAvailable()) {
    return;
  }

  localStorage.setItem(ANTENNA_SWR_STORAGE_KEY, serializeSwrStore(store));
}

export function pruneSwrStoreToAntennas(store: SwrStore, antennaIds: readonly string[]): SwrStore {
  const valid = new Set(antennaIds);
  return {
    version: 1,
    sweeps: store.sweeps.filter((sweep) => valid.has(sweep.antennaId)),
  };
}

export function sweepCountForAntenna(store: SwrStore, antennaId: string): number {
  return store.sweeps.filter((sweep) => sweep.antennaId === antennaId).length;
}

export function sweepCountForAntennas(store: SwrStore, antennaIds: readonly string[]): number {
  const ids = new Set(antennaIds);
  return store.sweeps.filter((sweep) => ids.has(sweep.antennaId)).length;
}

export function removeSweepsForAntennaIds(store: SwrStore, antennaIds: readonly string[]): SwrStore {
  if (antennaIds.length === 0) {
    return store;
  }

  const ids = new Set(antennaIds);

  return {
    version: 1,
    sweeps: store.sweeps.filter((sweep) => !ids.has(sweep.antennaId)),
  };
}

export function deleteSwrSweepsForAntennas(
  dropAntennaIds: readonly string[],
  validAntennaIds: readonly string[],
): SwrStore {
  const valid = new Set(validAntennaIds);
  const next = pruneSwrStoreToAntennas(
    removeSweepsForAntennaIds(readSwrStore(valid), dropAntennaIds),
    validAntennaIds,
  );
  writeSwrStore(next);
  return next;
}

export function swrChartXDomain(mhzValues: readonly number[]): { xMinMHz: number; xMaxMHz: number } {
  const values = mhzValues.filter((value) => Number.isFinite(value));

  if (values.length === 0) {
    return { xMinMHz: 0, xMaxMHz: 1 };
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || min * 0.02 || 0.02;
  const pad = span * 0.02;

  return {
    xMinMHz: Math.max(0, min - pad),
    xMaxMHz: max + pad,
  };
}

export function swrChartYDomain(swrValues: readonly number[]): { yMin: number; yMax: number } {
  const values = swrValues.filter((value) => Number.isFinite(value));
  const highest = values.length > 0 ? Math.max(...values) : 1;

  return {
    yMin: 1,
    yMax: Math.min(CHART_Y_MAX, Math.max(3, highest)),
  };
}

export function swrChartScales(mhzValues: readonly number[], swrValues: readonly number[]): SwrChartScales {
  const x = swrChartXDomain(mhzValues);
  const y = swrChartYDomain(swrValues);

  return { xMinMHz: x.xMinMHz, xMaxMHz: x.xMaxMHz, yMin: y.yMin, yMax: y.yMax };
}

export function plotSwrForChart(reading: SwrReading): { plotSwr: number; offScale: boolean } {
  const offScale = reading.swr > CHART_Y_MAX;
  return { plotSwr: offScale ? CHART_Y_MAX : reading.swr, offScale };
}

export function hamBandsOverlappingMHz(xMinMHz: number, xMaxMHz: number): Array<{ id: string; name: string; startMHz: number; endMHz: number }> {
  const overlays: Array<{ id: string; name: string; startMHz: number; endMHz: number }> = [];

  for (const band of AMATEUR_BANDS) {
    const startMHz = band.axisStartHz / 1_000_000;
    const endMHz = band.axisEndHz === null ? Number.POSITIVE_INFINITY : band.axisEndHz / 1_000_000;

    if (endMHz <= xMinMHz || startMHz >= xMaxMHz) {
      continue;
    }

    overlays.push({
      id: band.id,
      name: band.name,
      startMHz: Math.max(startMHz, xMinMHz),
      endMHz: Math.min(endMHz, xMaxMHz),
    });
  }

  return overlays;
}

function parseSweepList(value: unknown): SwrSweep[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const sweeps: SwrSweep[] = [];
  const seen = new Set<string>();

  for (const entry of value) {
    const sweep = normalizeSweep(entry);

    if (!sweep || seen.has(sweep.id)) {
      continue;
    }

    seen.add(sweep.id);
    sweeps.push(sweep);
  }

  return sweeps;
}

function normalizeSweep(value: unknown): SwrSweep | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id.trim() : '';
  const antennaId = typeof record.antennaId === 'string' ? record.antennaId.trim() : '';
  const date = typeof record.date === 'string' ? record.date.trim() : '';

  if (!id || !antennaId || swrDateFieldError(date) !== undefined) {
    return undefined;
  }

  const note =
    typeof record.note === 'string' && record.note.trim().length > 0 ? record.note.trim() : undefined;
  const createdAt = readTimestamp(record.createdAt) ?? Date.now();
  const updatedAt = readTimestamp(record.updatedAt) ?? createdAt;

  return {
    id,
    antennaId,
    date,
    note,
    readings: normalizeReadings(record.readings),
    createdAt,
    updatedAt,
  };
}

function normalizeReadings(value: unknown): SwrReading[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const readings: SwrReading[] = [];
  const seenHz = new Set<number>();

  for (const entry of value) {
    const reading = normalizeReading(entry);

    if (!reading) {
      continue;
    }

    const hz = Math.round(reading.freqMHz * 1_000_000);

    if (seenHz.has(hz)) {
      continue;
    }

    seenHz.add(hz);
    readings.push(reading);
  }

  return sortSwrReadings(readings);
}

function normalizeReading(value: unknown): SwrReading | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  const record = value as Record<string, unknown>;

  if (typeof record.freqMHz !== 'number' || typeof record.swr !== 'number') {
    return undefined;
  }

  const hz = Math.round(record.freqMHz * 1_000_000);
  const freqMHz = hz / 1_000_000;
  const swr = Math.round(record.swr * 100) / 100;

  if (freqMHz < FREQ_MIN_MHZ || freqMHz > FREQ_MAX_MHZ || swr < SWR_MIN || swr > SWR_MAX) {
    return undefined;
  }

  return { freqMHz, swr };
}

function readTimestamp(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined;
  }

  return Math.trunc(value);
}
