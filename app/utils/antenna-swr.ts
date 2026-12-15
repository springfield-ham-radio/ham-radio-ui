import { AMATEUR_BANDS } from '~/utils/amateur-bands';
import { createAntennaId } from '~/utils/antenna-station';
import { frequencyMHzFieldError, parseFrequencyMHz } from '~/utils/channel-edit';

export const ANTENNA_SWR_STORAGE_KEY = 'ham-radio-antenna-swr';

const FREQ_MIN_MHZ = 0.1;
const FREQ_MAX_MHZ = 1300;
const SWR_MIN = 1;
const SWR_MAX = 99.9;
const CHART_Y_MAX = 10;
const SWR_TEXT_RE = /^\d+(\.\d{1,2})?$/;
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
  return JSON.stringify(store);
}

export function readSwrStore(validAntennaIds?: ReadonlySet<string>): SwrStore {
  if (typeof localStorage === 'undefined') {
    return defaultSwrStore();
  }

  try {
    return parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY), validAntennaIds);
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

export function swrChartYDomain(swrValues: readonly number[]): { yMin: number; yMax: number } {
  const values = swrValues.filter((value) => Number.isFinite(value));
  const highest = values.length > 0 ? Math.max(...values) : 1;

  return {
    yMin: 1,
    yMax: Math.min(CHART_Y_MAX, Math.max(3, highest)),
  };
}

export function plotSwrForChart(reading: SwrReading): { plotSwr: number; offScale: boolean } {
  const offScale = reading.swr > CHART_Y_MAX;
  return { plotSwr: offScale ? CHART_Y_MAX : reading.swr, offScale };
}

export interface SwrChartTick {
  value: number;
  label: string;
}

export function swrChartNiceStep(spanMHz: number, targetTickCount = 6): number {
  if (!Number.isFinite(spanMHz) || spanMHz <= 0) {
    return 1;
  }

  const rough = spanMHz / Math.max(2, targetTickCount - 1);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  let niceUnit = 10;

  if (normalized <= 1) {
    niceUnit = 1;
  } else if (normalized <= 2) {
    niceUnit = 2;
  } else if (normalized <= 5) {
    niceUnit = 5;
  }

  return niceUnit * magnitude;
}

export function formatSwrChartMHzTick(valueMHz: number, stepMHz: number): string {
  if (stepMHz >= 1) {
    return String(Math.round(valueMHz));
  }

  const fractionDigits = stepMHz >= 0.1 ? 1 : stepMHz >= 0.01 ? 2 : 3;
  const fixed = valueMHz.toFixed(fractionDigits);

  return fixed.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

export function swrChartXTicks(xMinMHz: number, xMaxMHz: number): SwrChartTick[] {
  const span = xMaxMHz - xMinMHz;

  if (span <= 0) {
    return [{ value: xMinMHz, label: formatSwrChartMHzTick(xMinMHz, 1) }];
  }

  let stepMHz = swrChartNiceStep(span, 6);
  let ticks = buildSwrChartTicksInRange(xMinMHz, xMaxMHz, stepMHz);

  while (ticks.length > 7) {
    stepMHz = swrChartNiceStep(span, ticks.length - 1);
    ticks = buildSwrChartTicksInRange(xMinMHz, xMaxMHz, stepMHz);
    if (ticks.length > 7) {
      stepMHz *= 2;
      ticks = buildSwrChartTicksInRange(xMinMHz, xMaxMHz, stepMHz);
    }
  }

  while (ticks.length < 4 && stepMHz > span / 50) {
    stepMHz /= 2;
    ticks = buildSwrChartTicksInRange(xMinMHz, xMaxMHz, stepMHz);
  }

  return ticks.map((value) => ({
    value,
    label: formatSwrChartMHzTick(value, stepMHz),
  }));
}

export function swrChartYTicks(yMax: number, offScaleAbove10: boolean): SwrChartTick[] {
  const ticks: SwrChartTick[] = [];
  const seen = new Set<number>();

  function pushTick(value: number, label: string): void {
    const key = Math.round(value * 100);

    if (seen.has(key) || value < 1 - 1e-9 || value > yMax + 1e-9) {
      return;
    }

    seen.add(key);
    ticks.push({ value, label });
  }

  for (const anchor of [1, 1.5, 2, 3]) {
    pushTick(anchor, anchor.toFixed(1));
  }

  const topWhole = Math.min(10, Math.floor(yMax + 1e-9));

  for (let whole = 4; whole <= topWhole; whole += 1) {
    if (whole === 10 && offScaleAbove10) {
      pushTick(10, '>10');
    } else {
      pushTick(whole, String(whole));
    }
  }

  return ticks.sort((left, right) => left.value - right.value);
}

function buildSwrChartTicksInRange(minMHz: number, maxMHz: number, stepMHz: number): number[] {
  const ticks: number[] = [];
  const first = Math.ceil((minMHz - stepMHz * 0.001) / stepMHz) * stepMHz;

  for (let tick = first; tick <= maxMHz + stepMHz * 0.001; tick += stepMHz) {
    if (tick >= minMHz - stepMHz * 0.001 && tick <= maxMHz + stepMHz * 0.001) {
      ticks.push(Number(tick.toPrecision(12)));
    }
  }

  return ticks;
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
