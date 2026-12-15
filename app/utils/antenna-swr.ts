import { AMATEUR_BANDS, type AmateurBand } from '~/utils/amateur-bands';
import { parseFrequencyMHz } from '~/utils/channel-edit';

export const ANTENNA_SWR_STORAGE_KEY = 'ham-radio-antenna-swr';

export const SWR_FREQ_MIN_MHZ = 0.1;
export const SWR_FREQ_MAX_MHZ = 1300;
export const SWR_MIN = 1;
export const SWR_MAX = 99.9;
export const SWR_CHART_Y_CAP = 10;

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

export interface SwrBandOverlay {
  band: AmateurBand;
  startMHz: number;
  endMHz: number;
}

export interface SwrPlottedReading {
  freqMHz: number;
  swr: number;
  plotSwr: number;
  offScale: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

  if (mhz < SWR_FREQ_MIN_MHZ || mhz > SWR_FREQ_MAX_MHZ) {
    return `Frequency must be ${SWR_FREQ_MIN_MHZ}–${SWR_FREQ_MAX_MHZ} MHz`;
  }

  return undefined;
}

export function parseSwrFrequencyMHz(text: string): number | undefined {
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

  const decimalPart = trimmed.includes('.') ? trimmed.split('.')[1] : '';

  if (decimalPart && decimalPart.length > 2) {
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

    const otherHz = Math.round(readings[index]!.freqMHz * 1_000_000);

    if (otherHz === hz) {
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

export function readSwrStore(validAntennaIds?: ReadonlySet<string>): SwrStore {
  if (!import.meta.client) {
    return defaultSwrStore();
  }

  try {
    return parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY), validAntennaIds);
  } catch {
    return defaultSwrStore();
  }
}

export function writeSwrStore(store: SwrStore): void {
  if (!import.meta.client) {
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

export function sweepsForAntenna(store: SwrStore, antennaId: string): SwrSweep[] {
  return store.sweeps
    .filter((sweep) => sweep.antennaId === antennaId)
    .sort((left, right) => right.date.localeCompare(left.date) || right.updatedAt - left.updatedAt);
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

export function addSweepToStore(
  store: SwrStore,
  sweep: SwrSweep,
): SwrStore {
  return {
    version: 1,
    sweeps: [...store.sweeps, normalizeSweep(sweep)!],
  };
}

export function replaceSweepInStore(store: SwrStore, sweep: SwrSweep): SwrStore {
  const normalized = normalizeSweep(sweep);

  if (!normalized) {
    return store;
  }

  return {
    version: 1,
    sweeps: store.sweeps.map((entry) => (entry.id === sweep.id ? normalized : entry)),
  };
}

export function removeSweepFromStore(store: SwrStore, id: string): SwrStore {
  return {
    version: 1,
    sweeps: store.sweeps.filter((sweep) => sweep.id !== id),
  };
}

export function antennaIdsFromStationDelete(
  antennas: readonly { id: string; stationId?: string; radioId?: string }[],
  stationId: string,
): string[] {
  return antennas.filter((antenna) => !antenna.radioId && antenna.stationId === stationId).map((antenna) => antenna.id);
}

export function antennaIdsFromRadioDelete(
  antennas: readonly { id: string; radioId?: string }[],
  radioId: string,
): string[] {
  return antennas.filter((antenna) => antenna.radioId === radioId).map((antenna) => antenna.id);
}

export function swrChartScales(readingsMHz: readonly number[], swrValues: readonly number[]): SwrChartScales {
  const xValues = readingsMHz.filter((value) => Number.isFinite(value));

  if (xValues.length === 0) {
    return { xMinMHz: 0, xMaxMHz: 1, yMin: 1, yMax: 3 };
  }

  const xMinRaw = Math.min(...xValues);
  const xMaxRaw = Math.max(...xValues);
  const xSpan = xMaxRaw - xMinRaw || xMinRaw * 0.02 || 0.02;
  const xPad = xSpan * 0.02;

  const yValues = swrValues.filter((value) => Number.isFinite(value));
  const highestShown = yValues.length > 0 ? Math.max(...yValues) : 1;
  const yMax = Math.min(SWR_CHART_Y_CAP, Math.max(3, highestShown));

  return {
    xMinMHz: Math.max(0, xMinRaw - xPad),
    xMaxMHz: xMaxRaw + xPad,
    yMin: 1,
    yMax,
  };
}

export function plotSwrReading(reading: SwrReading): SwrPlottedReading {
  const offScale = reading.swr > SWR_CHART_Y_CAP;

  return {
    freqMHz: reading.freqMHz,
    swr: reading.swr,
    plotSwr: offScale ? SWR_CHART_Y_CAP : reading.swr,
    offScale,
  };
}

export function hamBandsOverlappingMHz(xMinMHz: number, xMaxMHz: number): SwrBandOverlay[] {
  const overlays: SwrBandOverlay[] = [];

  for (const band of AMATEUR_BANDS) {
    const startMHz = band.axisStartHz / 1_000_000;
    const endMHz = band.axisEndHz === null ? Number.POSITIVE_INFINITY : band.axisEndHz / 1_000_000;

    if (endMHz <= xMinMHz || startMHz >= xMaxMHz) {
      continue;
    }

    overlays.push({
      band,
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

  if (!id) {
    return undefined;
  }

  const antennaId = typeof record.antennaId === 'string' ? record.antennaId.trim() : '';

  if (!antennaId) {
    return undefined;
  }

  const date = typeof record.date === 'string' ? record.date.trim() : '';

  if (swrDateFieldError(date) !== undefined) {
    return undefined;
  }

  const createdAt = optionalTimestamp(record.createdAt) ?? Date.now();
  const updatedAt = optionalTimestamp(record.updatedAt) ?? createdAt;
  const note = optionalNote(record.note);
  const readings = normalizeReadings(record.readings);

  return {
    id,
    antennaId,
    date,
    note,
    readings,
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
  const freqMHz = optionalFreqMHz(record.freqMHz);

  if (freqMHz === undefined) {
    return undefined;
  }

  const swr = optionalSwr(record.swr);

  if (swr === undefined) {
    return undefined;
  }

  return { freqMHz, swr };
}

function optionalFreqMHz(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }

  const hz = Math.round(value * 1_000_000);
  const mhz = hz / 1_000_000;

  if (mhz < SWR_FREQ_MIN_MHZ || mhz > SWR_FREQ_MAX_MHZ) {
    return undefined;
  }

  return mhz;
}

function optionalSwr(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }

  const rounded = Math.round(value * 100) / 100;

  if (rounded < SWR_MIN || rounded > SWR_MAX) {
    return undefined;
  }

  return rounded;
}

function optionalNote(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}

function optionalTimestamp(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined;
  }

  return Math.trunc(value);
}
