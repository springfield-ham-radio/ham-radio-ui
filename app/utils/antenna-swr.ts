import { AMATEUR_BANDS } from '~/utils/amateur-bands';
import { createAntennaId } from '~/utils/antenna-station';
import { isAntennaBandId, sortAntennaBands, type AntennaBandId } from '~/utils/antenna-types';
import { frequencyMHzFieldError, parseFrequencyMHz } from '~/utils/channel-edit';

export const ANTENNA_SWR_STORAGE_KEY = 'ham-radio-antenna-swr';

const FREQ_MIN_MHZ = 0.1;
const FREQ_MAX_MHZ = 1300;
const SWR_MIN = 1;
const SWR_MAX = 99.9;
const CHART_Y_MAX = 10;
const SWR_TEXT_RE = /^\d+(\.\d{1,2})?$/;
const POWER_TEXT_RE = /^\d+(\.\d)?$/;
const POWER_MIN_W = 0.1;
const POWER_MAX_W = 1500;
const POWER_FIELD_ERROR = 'Power must be 0.1–1500 W';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface SwrReading {
  freqMHz: number;
  swr: number;
}

export interface SwrSweep {
  id: string;
  antennaId: string;
  date: string;
  bandId?: AntennaBandId;
  powerW?: number;
  note?: string;
  readings: SwrReading[];
  createdAt: number;
  updatedAt: number;
}

export interface SwrStore {
  version: 1;
  sweeps: SwrSweep[];
}

type ParseResult = { value: number } | { error: string };

export function defaultSwrStore(): SwrStore {
  return { version: 1, sweeps: [] };
}

export function todayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export { createAntennaId as createSwrSweepId };

export function sortSwrReadings(readings: readonly SwrReading[]): SwrReading[] {
  return [...readings].sort((left, right) => left.freqMHz - right.freqMHz);
}

export function parseSwrFrequencyField(text: string): ParseResult {
  const rangeError = frequencyMHzFieldError(text);

  if (rangeError) {
    return { error: rangeError };
  }

  const hz = parseFrequencyMHz(text)!;
  const mhz = hz / 1_000_000;

  if (mhz < FREQ_MIN_MHZ || mhz > FREQ_MAX_MHZ) {
    return { error: `Frequency must be ${FREQ_MIN_MHZ}–${FREQ_MAX_MHZ} MHz` };
  }

  return { value: mhz };
}

export function parseSwrValueField(text: string): ParseResult {
  const trimmed = text.trim();

  if (!trimmed) {
    return { error: 'Enter SWR' };
  }

  if (!SWR_TEXT_RE.test(trimmed)) {
    return { error: 'Enter a valid SWR' };
  }

  const value = Number(trimmed);

  if (value < SWR_MIN || value > SWR_MAX) {
    return { error: `SWR must be ${SWR_MIN}–${SWR_MAX}` };
  }

  return { value: Math.round(value * 100) / 100 };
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

export function parseSwrStore(
  raw: string | null,
  validAntennaIds?: ReadonlySet<string>,
  antennaBandsByAntennaId?: ReadonlyMap<string, readonly AntennaBandId[]>,
): SwrStore {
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

    let sweeps = parseSweepList(record.sweeps);

    if (antennaBandsByAntennaId) {
      sweeps = sweeps.map((sweep) => migrateSweepBandId(sweep, antennaBandsByAntennaId));
    }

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
  return JSON.stringify(store);
}

export function readSwrStore(
  validAntennaIds?: ReadonlySet<string>,
  antennaBandsByAntennaId?: ReadonlyMap<string, readonly AntennaBandId[]>,
): SwrStore {
  if (typeof localStorage === 'undefined') {
    return defaultSwrStore();
  }

  try {
    return parseSwrStore(
      localStorage.getItem(ANTENNA_SWR_STORAGE_KEY),
      validAntennaIds,
      antennaBandsByAntennaId,
    );
  } catch {
    return defaultSwrStore();
  }
}

export function writeSwrStore(store: SwrStore): void {
  if (typeof localStorage === 'undefined') {
    return;
  }

  localStorage.setItem(ANTENNA_SWR_STORAGE_KEY, serializeSwrStore(store));
}

export function sweepCountForAntennas(store: SwrStore, antennaIds: readonly string[]): number {
  const ids = new Set(antennaIds);
  return store.sweeps.filter((sweep) => ids.has(sweep.antennaId)).length;
}

export function removeSwrSweepsForAntennas(dropAntennaIds: readonly string[]): SwrStore {
  if (dropAntennaIds.length === 0) {
    return readSwrStore();
  }

  const drop = new Set(dropAntennaIds);
  const next: SwrStore = {
    version: 1,
    sweeps: readSwrStore().sweeps.filter((sweep) => !drop.has(sweep.antennaId)),
  };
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

function niceRoundUpSwrPadded(value: number): number {
  if (value <= 3) {
    return Math.ceil(value * 2) / 2;
  }

  if (value <= 6) {
    return Math.ceil(value);
  }

  return Math.ceil(value / 2) * 2;
}

export function formatSweepPowerW(powerW: number): string {
  const rounded = Math.round(powerW * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);

  return `${text} W`;
}

export function sweepBaseLabel(sweep: SwrSweep): string {
  const parts = [sweep.date];

  if (sweep.powerW !== undefined) {
    parts.push(formatSweepPowerW(sweep.powerW));
  }

  const note = sweep.note?.trim();

  if (note) {
    parts.push(note);
  }

  return parts.join(' · ');
}

export function medianFrequencyMHz(readings: readonly SwrReading[]): number | undefined {
  if (readings.length === 0) {
    return undefined;
  }

  const sorted = sortSwrReadings(readings);
  const mid = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[mid]!.freqMHz;
  }

  return (sorted[mid - 1]!.freqMHz + sorted[mid]!.freqMHz) / 2;
}

export function amateurBandContainsMHz(bandId: AntennaBandId, freqMHz: number): boolean {
  const band = AMATEUR_BANDS.find((entry) => entry.id === bandId);

  if (!band) {
    return false;
  }

  const hz = freqMHz * 1_000_000;

  if (hz < band.axisStartHz) {
    return false;
  }

  return band.axisEndHz === null || hz <= band.axisEndHz;
}

export function inferSweepBandId(
  readings: readonly SwrReading[],
  antennaBands: readonly AntennaBandId[],
): AntennaBandId | undefined {
  const median = medianFrequencyMHz(readings);

  if (median === undefined) {
    return undefined;
  }

  for (const bandId of sortAntennaBands(antennaBands)) {
    if (amateurBandContainsMHz(bandId, median)) {
      return bandId;
    }
  }

  return undefined;
}

export function swrBandTabIds(
  antennaBands: readonly AntennaBandId[],
  sweeps: readonly SwrSweep[],
): { bandIds: AntennaBandId[]; showUnassigned: boolean } {
  const merged = new Set<AntennaBandId>(antennaBands);
  let showUnassigned = false;

  for (const sweep of sweeps) {
    if (sweep.bandId) {
      merged.add(sweep.bandId);
    } else {
      showUnassigned = true;
    }
  }

  return {
    bandIds: sortAntennaBands([...merged]),
    showUnassigned,
  };
}

export function parseSwrPowerField(text: string): ParseResult | { blank: true } {
  const trimmed = text.trim();

  if (!trimmed) {
    return { blank: true };
  }

  if (!POWER_TEXT_RE.test(trimmed)) {
    return { error: POWER_FIELD_ERROR };
  }

  const value = Number(trimmed);

  if (value < POWER_MIN_W || value > POWER_MAX_W) {
    return { error: POWER_FIELD_ERROR };
  }

  return { value: Math.round(value * 10) / 10 };
}

export function sweepDisplayLabels(sweeps: readonly SwrSweep[]): Map<string, string> {
  const ordered = [...sweeps].sort(
    (left, right) => left.createdAt - right.createdAt || left.id.localeCompare(right.id),
  );
  const baseCounts = new Map<string, number>();

  for (const sweep of ordered) {
    const base = sweepBaseLabel(sweep);
    baseCounts.set(base, (baseCounts.get(base) ?? 0) + 1);
  }

  const running = new Map<string, number>();
  const labels = new Map<string, string>();

  for (const sweep of ordered) {
    const base = sweepBaseLabel(sweep);
    const duplicateGroup = (baseCounts.get(base) ?? 0) > 1;

    if (!duplicateGroup) {
      labels.set(sweep.id, base);
      continue;
    }

    const suffix = (running.get(base) ?? 0) + 1;
    running.set(base, suffix);
    labels.set(sweep.id, `${base} (${suffix})`);
  }

  return labels;
}

export function swrChartYAxisTickValues(yMax: number, interval: number): number[] {
  const ticks: number[] = [1];

  if (yMax <= 1) {
    return ticks;
  }

  if (interval === 0.5) {
    for (let value = 1.5; value <= yMax + 1e-9; value += 0.5) {
      ticks.push(Math.round(value * 2) / 2);
    }

    return ticks;
  }

  if (interval === 1) {
    for (let value = 2; value <= yMax + 1e-9; value += 1) {
      ticks.push(value);
    }

    return ticks;
  }

  if (yMax >= 2) {
    ticks.push(2);
  }

  for (let value = 4; value <= yMax + 1e-9; value += 2) {
    ticks.push(value);
  }

  return ticks;
}

export function swrChartYMax(
  plottedSwrValues: readonly number[],
  hasReadingAboveTen: boolean,
): { yMax: number; showTopClampLabel: boolean; interval: number } {
  if (hasReadingAboveTen) {
    return { yMax: CHART_Y_MAX, showTopClampLabel: true, interval: 2 };
  }

  const highest = plottedSwrValues
    .filter((value) => Number.isFinite(value))
    .reduce((max, value) => Math.max(max, value), 1);
  const padded = highest * 1.1;
  const yMax = Math.min(CHART_Y_MAX, Math.max(3, niceRoundUpSwrPadded(padded)));
  const interval = yMax <= 3 ? 0.5 : yMax <= 6 ? 1 : 2;

  return { yMax, showTopClampLabel: false, interval };
}

export function swrChartYDomain(swrValues: readonly number[]): { yMin: number; yMax: number } {
  const hasReadingAboveTen = swrValues.some((value) => value > CHART_Y_MAX);
  const plotted = swrValues.map((swr) => plotSwrForChart({ freqMHz: 0, swr }).plotSwr);
  const { yMax } = swrChartYMax(plotted, hasReadingAboveTen);

  return { yMin: 1, yMax };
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
  const bandId = isAntennaBandId(record.bandId) ? record.bandId : undefined;
  const powerW = normalizeSweepPowerW(record.powerW);
  const createdAt = readTimestamp(record.createdAt) ?? Date.now();
  const updatedAt = readTimestamp(record.updatedAt) ?? createdAt;

  return {
    id,
    antennaId,
    date,
    bandId,
    powerW,
    note,
    readings: normalizeReadings(record.readings),
    createdAt,
    updatedAt,
  };
}

function normalizeSweepPowerW(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }

  const rounded = Math.round(value * 10) / 10;

  if (rounded < POWER_MIN_W || rounded > POWER_MAX_W) {
    return undefined;
  }

  return rounded;
}

function migrateSweepBandId(
  sweep: SwrSweep,
  antennaBandsByAntennaId: ReadonlyMap<string, readonly AntennaBandId[]>,
): SwrSweep {
  if (sweep.bandId) {
    return sweep;
  }

  const antennaBands = antennaBandsByAntennaId.get(sweep.antennaId);

  if (!antennaBands) {
    return sweep;
  }

  const inferred = inferSweepBandId(sweep.readings, antennaBands);

  if (!inferred) {
    return sweep;
  }

  return { ...sweep, bandId: inferred };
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
