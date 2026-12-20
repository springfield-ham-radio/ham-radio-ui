import { Frequency, RadioToneType, type RadioTone } from '@springfield/ham-radio-api';
import { normalizeDecimalField, parseFrequencyMHz } from '~/utils/channel-edit';
import {
  detectDelimiter,
  parseDelimitedRows,
  prepareDelimitedText,
  type DelimitedImportIssue,
  type ParsedDelimitedRow,
} from '~/utils/delimited-text';
import { maidenheadToPoint } from '~/utils/location-format';
import { chirpTransmitFrequency, repeaterOnAirFromStatus, repeaterUseFromLabel } from '~/utils/repeater-import';
import { parseTone, type ParsedSavedChannelsCsv } from '~/utils/saved-channels-csv';
import {
  coordinatesFromPair,
  type RepeaterUse,
  type SavedChannelKind,
  type SavedChannelRecordColumns,
} from '~/utils/saved-channels-db';

export const CSV_COLUMN_MAPPINGS_STORAGE_KEY = 'ham-radio-csv-column-mappings';

export const CSV_MAPPING_SAMPLE_ROW_LIMIT = 5;

export type CsvTxMode = 'tx-column' | 'chirp-duplex' | 'repeaterbook-input';

export interface CsvColumnMap {
  rxFrequency?: string;
  txFrequency?: string;
  duplex?: string;
  offset?: string;
  inputFrequency?: string;
  name?: string;
  callsign?: string;
  notes?: string;
  txTone?: string;
  txToneType?: string;
  txToneValue?: string;
  rxTone?: string;
  rxToneType?: string;
  rxToneValue?: string;
  latitude?: string;
  longitude?: string;
  grid?: string;
  use?: string;
  onAir?: string;
}

export interface CsvColumnMappingPreset {
  id: string;
  name: string;
  headerSignature: string;
  columnMap: CsvColumnMap;
  txMode: CsvTxMode;
  rowKind: SavedChannelKind;
}

export interface InspectedCsvTable {
  headers: string[];
  headerSignature: string;
  sampleRows: string[][];
  rows: ParsedDelimitedRow[];
  decimalComma: boolean;
}

const NONE_TONE: RadioTone = { tone: 0, type: RadioToneType.CTCSS };

const EMPTY_RECORD_COLUMNS: SavedChannelRecordColumns = {
  sourceKey: false,
  sourceFormat: false,
  city: false,
  county: false,
  state: false,
  country: false,
  landmark: false,
  modes: false,
  lastUpdate: false,
};

const COLUMN_MAP_KEYS: Array<keyof CsvColumnMap> = [
  'rxFrequency',
  'txFrequency',
  'duplex',
  'offset',
  'inputFrequency',
  'name',
  'callsign',
  'notes',
  'txTone',
  'txToneType',
  'txToneValue',
  'rxTone',
  'rxToneType',
  'rxToneValue',
  'latitude',
  'longitude',
  'grid',
  'use',
  'onAir',
];

export function normalizeCsvHeader(value: string): string {
  return value.trim().toLowerCase().replaceAll(/[\s-]+/g, '_');
}

/**
 * Stable signature for a header row. Order is preserved so two files with the
 * same columns in a different order stay distinct presets.
 */
export function csvHeaderSignature(headers: readonly string[]): string {
  return headers.map(normalizeCsvHeader).join('|');
}

export function inspectCsvTable(text: string): InspectedCsvTable {
  const prepared = prepareDelimitedText(text);
  const delimiter = detectDelimiter(prepared);
  const rows = parseDelimitedRows(prepared, delimiter);

  if (rows.length === 0) {
    throw new Error('CSV file is empty');
  }

  const headers = rows[0]!.cells.map((cell) => cell.trim());

  return {
    headers,
    headerSignature: csvHeaderSignature(headers),
    sampleRows: rows.slice(1, 1 + CSV_MAPPING_SAMPLE_ROW_LIMIT).map((row) => row.cells),
    rows,
    decimalComma: delimiter === ';',
  };
}

export function guessCsvColumnMap(headers: readonly string[]): { columnMap: CsvColumnMap; txMode: CsvTxMode } {
  const columnMap: CsvColumnMap = {
    rxFrequency: findHeader(headers, ['rx_mhz', 'rx', 'receive', 'frequency', 'output_freq', 'output']),
    txFrequency: findHeader(headers, ['tx_mhz', 'tx', 'transmit']),
    duplex: findHeader(headers, ['duplex']),
    offset: findHeader(headers, ['offset']),
    inputFrequency: findHeader(headers, ['input_freq', 'input_frequency', 'input']),
    name: findHeader(headers, ['name', 'location']),
    callsign: findHeader(headers, ['callsign', 'call']),
    notes: findHeader(headers, ['notes', 'comment']),
    txTone: findHeader(headers, ['tx_tone', 'pl', 'uplink_tone', 'uplink_ctcss', 'ctcss']),
    txToneType: findHeader(headers, ['tx_tone_type']),
    txToneValue: findHeader(headers, ['tx_tone']),
    rxTone: findHeader(headers, ['rx_tone', 'tsq', 'downlink_tone', 'downlink_ctcss']),
    rxToneType: findHeader(headers, ['rx_tone_type']),
    rxToneValue: findHeader(headers, ['rx_tone']),
    latitude: findHeader(headers, ['latitude', 'lat']),
    longitude: findHeader(headers, ['longitude', 'lon', 'lng', 'long']),
    grid: findHeader(headers, ['grid', 'gridsquare', 'maidenhead', 'locator']),
    use: findHeader(headers, ['use']),
    onAir: findHeader(headers, ['on_air', 'operational_status', 'op_status']),
  };

  if (columnMap.txToneType && columnMap.txToneValue) {
    delete columnMap.txTone;
  } else {
    delete columnMap.txToneType;
    delete columnMap.txToneValue;
  }

  if (columnMap.rxToneType && columnMap.rxToneValue) {
    delete columnMap.rxTone;
  } else {
    delete columnMap.rxToneType;
    delete columnMap.rxToneValue;
  }

  let txMode: CsvTxMode = 'tx-column';

  if (!columnMap.txFrequency && columnMap.duplex && columnMap.offset) {
    txMode = 'chirp-duplex';
  } else if (!columnMap.txFrequency && columnMap.inputFrequency) {
    txMode = 'repeaterbook-input';
  }

  return { columnMap, txMode };
}

export function csvColumnMappingError(
  columnMap: CsvColumnMap,
  txMode: CsvTxMode,
): string | undefined {
  if (!columnMap.rxFrequency?.trim()) {
    return 'Map the RX frequency column.';
  }

  if (txMode === 'tx-column' && !columnMap.txFrequency?.trim()) {
    return 'Map the TX frequency column.';
  }

  if (txMode === 'chirp-duplex' && (!columnMap.duplex?.trim() || !columnMap.offset?.trim())) {
    return 'Map the Duplex and Offset columns.';
  }

  if (txMode === 'repeaterbook-input' && !columnMap.inputFrequency?.trim()) {
    return 'Map the Input Freq column.';
  }

  return undefined;
}

/**
 * Parse an arbitrary delimited file with a saved or edited column map.
 * Mapped rows have no source key, so re-import matches by kind, label, and frequencies.
 */
export function parseMappedChannelsCsv(
  text: string,
  mapping: { columnMap: CsvColumnMap; txMode: CsvTxMode; rowKind: SavedChannelKind },
): ParsedSavedChannelsCsv {
  const table = inspectCsvTable(text);
  const mappingError = csvColumnMappingError(mapping.columnMap, mapping.txMode);

  if (mappingError) {
    throw new Error(mappingError);
  }

  const headerIndex = new Map(table.headers.map((header, index) => [normalizeCsvHeader(header), index]));
  const issues: DelimitedImportIssue[] = [];
  const channels: ParsedSavedChannelsCsv['channels'] = [];
  const notes: Array<string | undefined> = [];
  const kinds: SavedChannelKind[] = [];
  const uses: Array<RepeaterUse | undefined> = [];
  const onAir: Array<boolean | undefined> = [];
  const callsigns: Array<string | undefined> = [];
  const latitudes: Array<number | undefined> = [];
  const longitudes: Array<number | undefined> = [];
  const frequencyOptions = { decimalComma: table.decimalComma };
  const rowKind = mapping.rowKind === 'repeater' ? 'repeater' : 'channel';

  const cell = (cells: string[], header: string | undefined): string => {
    if (!header?.trim()) {
      return '';
    }

    const index = headerIndex.get(normalizeCsvHeader(header));

    if (index === undefined) {
      return '';
    }

    return cells[index]?.trim() ?? '';
  };

  for (let rowIndex = 1; rowIndex < table.rows.length; rowIndex += 1) {
    const { line, cells } = table.rows[rowIndex]!;
    const receiveHz = parseFrequencyMHz(cell(cells, mapping.columnMap.rxFrequency), frequencyOptions);

    if (receiveHz === undefined) {
      issues.push({
        line,
        column: mapping.columnMap.rxFrequency,
        reason: 'Invalid receive frequency',
      });
      continue;
    }

    const transmitHz = mappedTransmitFrequency(cells, mapping, receiveHz, frequencyOptions, cell);

    if (transmitHz === undefined) {
      issues.push({
        line,
        column: txIssueColumn(mapping),
        reason: 'Invalid transmit frequency',
      });
      continue;
    }

    const transmitTone = mappedTone(
      cells,
      mapping.columnMap.txTone,
      mapping.columnMap.txToneType,
      mapping.columnMap.txToneValue,
      table.decimalComma,
      'tx',
      cell,
    );

    if ('error' in transmitTone) {
      issues.push({ line, column: transmitTone.column, reason: transmitTone.error });
      continue;
    }

    const receiveTone = mappedTone(
      cells,
      mapping.columnMap.rxTone,
      mapping.columnMap.rxToneType,
      mapping.columnMap.rxToneValue,
      table.decimalComma,
      'rx',
      cell,
    );

    if ('error' in receiveTone) {
      issues.push({ line, column: receiveTone.column, reason: receiveTone.error });
      continue;
    }

    const point = mappedCoordinates(cells, mapping.columnMap, cell);

    if (point.error) {
      issues.push({ line, column: point.column, reason: point.error });
      continue;
    }

    const name = cell(cells, mapping.columnMap.name);
    const callsign = cell(cells, mapping.columnMap.callsign);
    const note = cell(cells, mapping.columnMap.notes);

    channels.push({
      name: name || undefined,
      transmitFrequency: Frequency(transmitHz),
      receiveFrequency: Frequency(receiveHz),
      transmitTone,
      receiveTone,
    });
    notes.push(note || undefined);
    kinds.push(rowKind);
    uses.push(rowKind === 'repeater' ? repeaterUseFromLabel(cell(cells, mapping.columnMap.use)) : undefined);
    onAir.push(rowKind === 'repeater' ? repeaterOnAirFromStatus(cell(cells, mapping.columnMap.onAir)) : undefined);
    callsigns.push(rowKind === 'repeater' ? callsign || undefined : undefined);
    latitudes.push(point.latitude);
    longitudes.push(point.longitude);
  }

  return {
    source: 'library',
    issues,
    channels,
    notes,
    kinds,
    uses,
    onAir,
    callsigns,
    latitudes,
    longitudes,
    linkedNodes: channels.map(() => ({})),
    sourceKeys: channels.map(() => undefined),
    sourceFormats: channels.map(() => undefined),
    cities: channels.map(() => undefined),
    counties: channels.map(() => undefined),
    states: channels.map(() => undefined),
    countries: channels.map(() => undefined),
    landmarks: channels.map(() => undefined),
    modes: channels.map(() => undefined),
    lastUpdates: channels.map(() => undefined),
    recordColumns: EMPTY_RECORD_COLUMNS,
    replaceLinkedNodes: false,
    replaceLinkedPresence: false,
  };
}

export function parseCsvColumnMappingStore(raw: string | null): CsvColumnMappingPreset[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.flatMap((entry) => {
      const preset = parsePreset(entry);
      return preset ? [preset] : [];
    });
  } catch {
    return [];
  }
}

export function readCsvColumnMappingPresets(): CsvColumnMappingPreset[] {
  if (typeof localStorage === 'undefined') {
    return [];
  }

  try {
    return parseCsvColumnMappingStore(localStorage.getItem(CSV_COLUMN_MAPPINGS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function writeCsvColumnMappingPresets(presets: readonly CsvColumnMappingPreset[]): void {
  if (typeof localStorage === 'undefined') {
    return;
  }

  localStorage.setItem(CSV_COLUMN_MAPPINGS_STORAGE_KEY, JSON.stringify(presets));
}

export function saveCsvColumnMappingPreset(
  preset: Omit<CsvColumnMappingPreset, 'id'> & { id?: string },
  existing: readonly CsvColumnMappingPreset[] = readCsvColumnMappingPresets(),
): CsvColumnMappingPreset[] {
  const name = preset.name.trim();

  if (!name) {
    throw new Error('Preset name is required');
  }

  const nextPreset: CsvColumnMappingPreset = {
    id: preset.id?.trim() || crypto.randomUUID(),
    name,
    headerSignature: preset.headerSignature,
    columnMap: { ...preset.columnMap },
    txMode: preset.txMode,
    rowKind: preset.rowKind === 'repeater' ? 'repeater' : 'channel',
  };
  const index = existing.findIndex((entry) => entry.id === nextPreset.id);
  const next = index === -1 ? [...existing, nextPreset] : existing.map((entry, i) => (i === index ? nextPreset : entry));
  writeCsvColumnMappingPresets(next);
  return next;
}

export function renameCsvColumnMappingPreset(
  id: string,
  name: string,
  existing: readonly CsvColumnMappingPreset[] = readCsvColumnMappingPresets(),
): CsvColumnMappingPreset[] {
  const trimmed = name.trim();

  if (!trimmed) {
    throw new Error('Preset name is required');
  }

  const next = existing.map((entry) => (entry.id === id ? { ...entry, name: trimmed } : entry));
  writeCsvColumnMappingPresets(next);
  return next;
}

export function deleteCsvColumnMappingPreset(
  id: string,
  existing: readonly CsvColumnMappingPreset[] = readCsvColumnMappingPresets(),
): CsvColumnMappingPreset[] {
  const next = existing.filter((entry) => entry.id !== id);
  writeCsvColumnMappingPresets(next);
  return next;
}

export function matchCsvColumnMappingPreset(
  headerSignature: string,
  presets: readonly CsvColumnMappingPreset[] = readCsvColumnMappingPresets(),
): CsvColumnMappingPreset | undefined {
  return presets.find((preset) => preset.headerSignature === headerSignature);
}

function findHeader(headers: readonly string[], candidates: readonly string[]): string | undefined {
  const normalized = headers.map((header) => ({ header, key: normalizeCsvHeader(header) }));

  for (const candidate of candidates) {
    const match = normalized.find((entry) => entry.key === candidate);

    if (match) {
      return match.header;
    }
  }

  return undefined;
}

function mappedTransmitFrequency(
  cells: string[],
  mapping: { columnMap: CsvColumnMap; txMode: CsvTxMode },
  receiveHz: number,
  frequencyOptions: { decimalComma: boolean },
  cell: (cells: string[], header: string | undefined) => string,
): number | undefined {
  if (mapping.txMode === 'chirp-duplex') {
    const duplex = cell(cells, mapping.columnMap.duplex).trim().toLowerCase();
    const offsetRaw = cell(cells, mapping.columnMap.offset);
    const offsetHz = parseFrequencyMHz(offsetRaw, frequencyOptions) ?? 0;
    return chirpTransmitFrequency(receiveHz, duplex, offsetHz, offsetRaw, frequencyOptions);
  }

  if (mapping.txMode === 'repeaterbook-input') {
    return parseFrequencyMHz(cell(cells, mapping.columnMap.inputFrequency), frequencyOptions) ?? receiveHz;
  }

  return parseFrequencyMHz(cell(cells, mapping.columnMap.txFrequency), frequencyOptions);
}

function txIssueColumn(mapping: { columnMap: CsvColumnMap; txMode: CsvTxMode }): string | undefined {
  if (mapping.txMode === 'chirp-duplex') {
    return mapping.columnMap.offset ?? mapping.columnMap.duplex;
  }

  if (mapping.txMode === 'repeaterbook-input') {
    return mapping.columnMap.inputFrequency;
  }

  return mapping.columnMap.txFrequency;
}

function mappedTone(
  cells: string[],
  combinedHeader: string | undefined,
  typeHeader: string | undefined,
  valueHeader: string | undefined,
  decimalComma: boolean,
  prefix: 'tx' | 'rx',
  cell: (cells: string[], header: string | undefined) => string,
): RadioTone | { error: string; column: string } {
  if (typeHeader?.trim() && valueHeader?.trim()) {
    return parseTone(cell(cells, typeHeader), cell(cells, valueHeader), decimalComma, prefix);
  }

  if (!combinedHeader?.trim()) {
    return NONE_TONE;
  }

  const raw = cell(cells, combinedHeader);
  const inferred = inferCombinedTone(raw, decimalComma);

  if ('error' in inferred) {
    return { error: inferred.error, column: combinedHeader };
  }

  return inferred;
}

function inferCombinedTone(raw: string, decimalComma: boolean): RadioTone | { error: string } {
  const value = raw.trim();

  if (!value || /^(none|csq|off|no|n\/a|0|0\.0)$/i.test(value)) {
    return NONE_TONE;
  }

  const dcsPrefixed = value.match(/^d(?:tcs|cs)?\s*(\d{2,3}[nr]?)$/i);

  if (dcsPrefixed) {
    const parsed = parseTone('DCS', dcsPrefixed[1]!, decimalComma, 'tx');
    return 'error' in parsed ? { error: parsed.error } : parsed;
  }

  if (/^\d{2,3}[nr]$/i.test(value) || /^0\d{2}$/.test(value)) {
    const parsed = parseTone('DCS', value, decimalComma, 'tx');
    return 'error' in parsed ? { error: parsed.error } : parsed;
  }

  const normalized = normalizeDecimalField(value.replace(/hz$/i, ''), decimalComma);
  const asNumber = Number(normalized);

  if (Number.isFinite(asNumber) && asNumber >= 60 && asNumber <= 260) {
    const parsed = parseTone('CTCSS', value.replace(/hz$/i, ''), decimalComma, 'tx');
    return 'error' in parsed ? { error: parsed.error } : parsed;
  }

  if (/^\d{2,3}$/.test(value)) {
    const parsed = parseTone('DCS', value, decimalComma, 'tx');
    return 'error' in parsed ? { error: parsed.error } : parsed;
  }

  return { error: `Invalid tone "${raw}"` };
}

function mappedCoordinates(
  cells: string[],
  columnMap: CsvColumnMap,
  cell: (cells: string[], header: string | undefined) => string,
): { latitude?: number; longitude?: number; error?: string; column?: string } {
  const latitudeRaw = cell(cells, columnMap.latitude);
  const longitudeRaw = cell(cells, columnMap.longitude);

  if (columnMap.latitude?.trim() || columnMap.longitude?.trim()) {
    if (!latitudeRaw && !longitudeRaw) {
      return {};
    }

    const latitude = Number(latitudeRaw);
    const longitude = Number(longitudeRaw);
    const point = coordinatesFromPair(
      Number.isFinite(latitude) ? latitude : undefined,
      Number.isFinite(longitude) ? longitude : undefined,
    );

    if (point.latitude === undefined || point.longitude === undefined) {
      return {
        error: 'Invalid coordinates',
        column: columnMap.latitude || columnMap.longitude,
      };
    }

    return point;
  }

  const grid = cell(cells, columnMap.grid);

  if (!columnMap.grid?.trim() || !grid) {
    return {};
  }

  const point = maidenheadToPoint(grid);

  if (!point) {
    return { error: `Invalid Maidenhead grid "${grid}"`, column: columnMap.grid };
  }

  return coordinatesFromPair(point.latitude, point.longitude);
}

function parsePreset(value: unknown): CsvColumnMappingPreset | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id.trim() : '';
  const name = typeof record.name === 'string' ? record.name.trim() : '';
  const headerSignature = typeof record.headerSignature === 'string' ? record.headerSignature : '';
  const txMode = record.txMode;
  const rowKind = record.rowKind === 'repeater' ? 'repeater' : 'channel';

  if (!id || !name || !headerSignature || !isTxMode(txMode)) {
    return undefined;
  }

  return {
    id,
    name,
    headerSignature,
    columnMap: parseColumnMap(record.columnMap),
    txMode,
    rowKind,
  };
}

function parseColumnMap(value: unknown): CsvColumnMap {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const record = value as Record<string, unknown>;
  const columnMap: CsvColumnMap = {};

  for (const key of COLUMN_MAP_KEYS) {
    const entry = record[key];

    if (typeof entry === 'string' && entry.trim()) {
      columnMap[key] = entry;
    }
  }

  return columnMap;
}

function isTxMode(value: unknown): value is CsvTxMode {
  return value === 'tx-column' || value === 'chirp-duplex' || value === 'repeaterbook-input';
}
