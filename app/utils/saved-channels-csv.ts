import {
  Frequency,
  RadioToneType,
  type RadioChannel,
  type RadioTone,
} from '@springfield/ham-radio-api';
import { formatFrequencyMHz, normalizeDecimalField, parseFrequencyMHz } from '~/utils/channel-edit';
import { isValidLatitude, isValidLongitude } from '~/utils/maidenhead';
import {
  detectRepeaterImportFormat,
  importedRepeaterNotes,
  importedRepeaterToRadioChannel,
  parseRepeaterImportRows,
  repeaterOnAirFromStatus,
  repeaterUseFromLabel,
  type ParsedRepeater,
} from '~/utils/repeater-import';
import {
  detectDelimiter,
  parseDelimitedRows,
  prepareDelimitedText,
  type DelimitedImportIssue,
} from '~/utils/delimited-text';
import {
  formatLinkedPresence,
  linkedNodesForKind,
  normalizeLinkedNodes,
  parseLinkedNode,
  parseLinkedPresence,
  type LinkedNodes,
} from '~/utils/linked-nodes';
import {
  coordinatesFromPair,
  type RepeaterUse,
  type SavedChannel,
  type SavedChannelKind,
  type SavedChannelRecordColumns,
  type SavedChannelSourceFormat,
  sourceFormatFromDb,
} from '~/utils/saved-channels-db';

export const SAVED_CHANNELS_CSV_HEADER =
  'name,tx_mhz,rx_mhz,tx_tone_type,tx_tone,rx_tone_type,rx_tone,notes,kind,use,on_air,callsign,latitude,longitude,allstar_node,echolink_node,irlp_node,wires_node,allstar,echolink,irlp,wires,source_key,source_format,city,county,state,country,landmark,modes,last_update';

export interface ParsedSavedChannelsCsv {
  source: 'library' | 'repeaterbook' | 'chirp';
  issues: DelimitedImportIssue[];
  repeaters?: ParsedRepeater[];
  channels: RadioChannel[];
  notes: Array<string | undefined>;
  kinds: SavedChannelKind[];
  uses: Array<RepeaterUse | undefined>;
  onAir: Array<boolean | undefined>;
  callsigns: Array<string | undefined>;
  latitudes: Array<number | undefined>;
  longitudes: Array<number | undefined>;
  linkedNodes: LinkedNodes[];
  sourceKeys: Array<string | undefined>;
  sourceFormats: Array<SavedChannelSourceFormat | undefined>;
  cities: Array<string | undefined>;
  counties: Array<string | undefined>;
  states: Array<string | undefined>;
  countries: Array<string | undefined>;
  landmarks: Array<string | undefined>;
  modes: Array<string | undefined>;
  lastUpdates: Array<string | undefined>;
  recordColumns: SavedChannelRecordColumns;
  /** When true, blank node columns replace stored node numbers on a matching row. */
  replaceLinkedNodes: boolean;
  /** When true, incoming presence flags replace stored presence on a matching row. */
  replaceLinkedPresence: boolean;
}

function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }

  return value;
}

function formatToneType(tone: RadioTone | undefined): string {
  if (!tone || !tone.tone) {
    return '';
  }

  return tone.type === RadioToneType.DCS ? 'DCS' : 'CTCSS';
}

function formatToneValue(tone: RadioTone | undefined): string {
  if (!tone || !tone.tone) {
    return '';
  }

  if (tone.type === RadioToneType.DCS) {
    const code = String(Math.trunc(tone.tone)).padStart(3, '0');
    return tone.polarity === 'R' ? `${code}R` : code;
  }

  return (tone.tone / 10).toFixed(1);
}

function formatCoordinate(value: number | undefined): string {
  if (value === undefined) {
    return '';
  }

  return String(value);
}

function formatOnAir(value: boolean | undefined): string {
  if (value === true) {
    return 'yes';
  }

  if (value === false) {
    return 'no';
  }

  return '';
}

/**
 * Serialize library channels to a portable CSV document.
 */
export function serializeSavedChannelsCsv(channels: SavedChannel[]): string {
  const lines = [SAVED_CHANNELS_CSV_HEADER];

  for (const channel of channels) {
    lines.push(
      [
        escapeCsvField(channel.name ?? ''),
        formatFrequencyMHz(channel.transmitFrequency),
        formatFrequencyMHz(channel.receiveFrequency),
        formatToneType(channel.transmitTone),
        formatToneValue(channel.transmitTone),
        formatToneType(channel.receiveTone),
        formatToneValue(channel.receiveTone),
        escapeCsvField(channel.notes ?? ''),
        channel.kind === 'repeater' ? 'repeater' : 'channel',
        channel.kind === 'repeater' ? (channel.use ?? '') : '',
        channel.kind === 'repeater' ? formatOnAir(channel.onAir) : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.callsign ?? '') : '',
        formatCoordinate(channel.latitude),
        formatCoordinate(channel.longitude),
        channel.kind === 'repeater' ? escapeCsvField(channel.allstarNode ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.echolinkNode ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.irlpNode ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.wiresNode ?? '') : '',
        channel.kind === 'repeater' ? formatLinkedPresence(channel.allstar) : '',
        channel.kind === 'repeater' ? formatLinkedPresence(channel.echolink) : '',
        channel.kind === 'repeater' ? formatLinkedPresence(channel.irlp) : '',
        channel.kind === 'repeater' ? formatLinkedPresence(channel.wires) : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.sourceKey ?? '') : '',
        channel.kind === 'repeater' ? (channel.sourceFormat ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.city ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.county ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.state ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.country ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.landmark ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.modes ?? '') : '',
        channel.kind === 'repeater' ? escapeCsvField(channel.lastUpdate ?? '') : '',
      ].join(','),
    );
  }

  return `${lines.join('\n')}\n`;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replaceAll(/[\s-]+/g, '_');
}

export function parseTone(
  typeRaw: string,
  valueRaw: string,
  decimalComma: boolean,
  columnPrefix: 'tx' | 'rx',
): RadioTone | { error: string; column: string } {
  const type = typeRaw.trim().toUpperCase();
  const value = normalizeDecimalField(valueRaw, decimalComma);
  const toneColumn = `${columnPrefix}_tone` as const;
  const typeColumn = `${columnPrefix}_tone_type` as const;

  if (!type || type === 'NONE' || !value) {
    return { tone: 0, type: RadioToneType.CTCSS };
  }

  if (type === 'DCS') {
    const match = value.trim().match(/^(\d{2,3})([nr])?$/i);

    if (!match) {
      return { error: `Invalid DCS tone "${valueRaw}"`, column: toneColumn };
    }

    const code = Number(match[1]);

    if (!Number.isFinite(code) || code <= 0) {
      return { error: `Invalid DCS tone "${valueRaw}"`, column: toneColumn };
    }

    const suffix = match[2]?.toUpperCase();

    if (suffix === 'R') {
      return { tone: Math.trunc(code), type: RadioToneType.DCS, polarity: 'R' };
    }

    return { tone: Math.trunc(code), type: RadioToneType.DCS };
  }

  if (type === 'CTCSS') {
    const hz = Number(value);

    if (!Number.isFinite(hz) || hz <= 0) {
      return { error: `Invalid CTCSS tone "${valueRaw}"`, column: toneColumn };
    }

    return { tone: Math.round(hz * 10), type: RadioToneType.CTCSS };
  }

  return { error: `Unknown tone type "${typeRaw}"`, column: typeColumn };
}

/**
 * Parse a HamBench library CSV, or a RepeaterBook / CHIRP export, into portable channels.
 */
export function parseSavedChannelsCsv(text: string): ParsedSavedChannelsCsv {
  const prepared = prepareDelimitedText(text);
  const delimiter = detectDelimiter(prepared);
  const parsedRows = parseDelimitedRows(prepared, delimiter);
  const decimalComma = delimiter === ';';

  if (parsedRows.length === 0) {
    throw new Error('CSV file is empty');
  }

  const header = parsedRows[0]!.cells.map(normalizeHeader);
  const repeaterFormat = detectRepeaterImportFormat(header);

  if (repeaterFormat) {
    const parsed = parseRepeaterImportRows(parsedRows, header, repeaterFormat, { decimalComma });
    return {
      source: parsed.format,
      issues: parsed.issues,
      repeaters: parsed.repeaters,
      channels: parsed.repeaters.map((repeater) => importedRepeaterToRadioChannel(repeater)),
      notes: parsed.repeaters.map((repeater) => importedRepeaterNotes(repeater)),
      kinds: parsed.repeaters.map(() => 'repeater'),
      uses: parsed.repeaters.map((repeater) => repeater.use),
      onAir: parsed.repeaters.map((repeater) => repeater.onAir),
      callsigns: parsed.repeaters.map((repeater) =>
        repeater.sourceFormat === 'repeaterbook' ? repeater.callsign || undefined : undefined,
      ),
      latitudes: parsed.repeaters.map((repeater) => repeater.latitude),
      longitudes: parsed.repeaters.map((repeater) => repeater.longitude),
      linkedNodes: parsed.repeaters.map((repeater) =>
        repeater.sourceFormat === 'repeaterbook'
          ? linkedNodesForKind('repeater', {
              allstarNode: repeater.allstarNode,
              echolinkNode: repeater.echolinkNode,
              irlpNode: repeater.irlpNode,
              wiresNode: repeater.wiresNode,
              allstar: repeater.allstar,
              echolink: repeater.echolink,
              irlp: repeater.irlp,
              wires: repeater.wires,
            })
          : {},
      ),
      sourceKeys: parsed.repeaters.map((repeater) => repeater.sourceKey),
      sourceFormats: parsed.repeaters.map((repeater) => repeater.sourceFormat),
      cities: parsed.repeaters.map((repeater) => repeater.city),
      counties: parsed.repeaters.map((repeater) => repeater.county),
      states: parsed.repeaters.map((repeater) => repeater.state),
      countries: parsed.repeaters.map((repeater) => repeater.country),
      landmarks: parsed.repeaters.map((repeater) => repeater.landmark),
      modes: parsed.repeaters.map((repeater) => repeater.modes),
      lastUpdates: parsed.repeaters.map((repeater) => repeater.lastUpdate),
      recordColumns: parsed.recordColumns,
      replaceLinkedNodes: parsed.nodeColumnsPresent,
      replaceLinkedPresence: parsed.nodeColumnsPresent || parsed.linkedTextColumnsPresent,
    };
  }

  const required = ['name', 'tx_mhz', 'rx_mhz', 'tx_tone_type', 'tx_tone', 'rx_tone_type', 'rx_tone'];

  for (const column of required) {
    if (!header.includes(column)) {
      throw new Error(`CSV is missing required column "${column}"`);
    }
  }

  const indexOf = (column: string): number => header.indexOf(column);
  const issues: DelimitedImportIssue[] = [];
  const frequencyOptions = { decimalComma };
  const channels: RadioChannel[] = [];
  const notes: Array<string | undefined> = [];
  const kinds: SavedChannelKind[] = [];
  const uses: Array<RepeaterUse | undefined> = [];
  const onAir: Array<boolean | undefined> = [];
  const callsigns: Array<string | undefined> = [];
  const latitudes: Array<number | undefined> = [];
  const longitudes: Array<number | undefined> = [];
  const linkedNodes: LinkedNodes[] = [];
  const sourceKeys: Array<string | undefined> = [];
  const sourceFormats: Array<SavedChannelSourceFormat | undefined> = [];
  const cities: Array<string | undefined> = [];
  const counties: Array<string | undefined> = [];
  const states: Array<string | undefined> = [];
  const countries: Array<string | undefined> = [];
  const landmarks: Array<string | undefined> = [];
  const modes: Array<string | undefined> = [];
  const lastUpdates: Array<string | undefined> = [];
  const nodeColumns = ['allstar_node', 'echolink_node', 'irlp_node', 'wires_node'] as const;
  const presenceColumns = ['allstar', 'echolink', 'irlp', 'wires'] as const;
  const replaceLinkedNodes = nodeColumns.some((column) => indexOf(column) !== -1);
  const replaceLinkedPresence = replaceLinkedNodes || presenceColumns.some((column) => indexOf(column) !== -1);

  for (let rowIndex = 1; rowIndex < parsedRows.length; rowIndex += 1) {
    const { line, cells } = parsedRows[rowIndex]!;
    const cell = (column: string): string => cells[indexOf(column)]?.trim() ?? '';

    const transmitHz = parseFrequencyMHz(cell('tx_mhz'), frequencyOptions);
    const receiveHz = parseFrequencyMHz(cell('rx_mhz'), frequencyOptions);

    if (transmitHz === undefined) {
      issues.push({ line, column: 'tx_mhz', reason: 'Invalid transmit frequency' });
      continue;
    }

    if (receiveHz === undefined) {
      issues.push({ line, column: 'rx_mhz', reason: 'Invalid receive frequency' });
      continue;
    }

    const transmitTone = parseTone(cell('tx_tone_type'), cell('tx_tone'), decimalComma, 'tx');

    if ('error' in transmitTone) {
      issues.push({ line, column: transmitTone.column, reason: transmitTone.error });
      continue;
    }

    const receiveTone = parseTone(cell('rx_tone_type'), cell('rx_tone'), decimalComma, 'rx');

    if ('error' in receiveTone) {
      issues.push({ line, column: receiveTone.column, reason: receiveTone.error });
      continue;
    }

    const name = cell('name');
    const note = indexOf('notes') === -1 ? '' : cell('notes');

    channels.push({
      name: name || undefined,
      transmitFrequency: Frequency(transmitHz),
      receiveFrequency: Frequency(receiveHz),
      transmitTone,
      receiveTone,
    });
    const kind = indexOf('kind') === -1 ? 'channel' : parseSavedChannelKind(cell('kind'));
    const use = kind === 'repeater' && indexOf('use') !== -1 ? repeaterUseFromLabel(cell('use')) : undefined;
    const air = kind === 'repeater' && indexOf('on_air') !== -1 ? repeaterOnAirFromStatus(cell('on_air')) : undefined;
    const callsign = kind === 'repeater' && indexOf('callsign') !== -1 ? cell('callsign') || undefined : undefined;

    const point = coordinatesFromPair(
      indexOf('latitude') === -1 ? undefined : parseOptionalCoordinate(cell('latitude'), isValidLatitude),
      indexOf('longitude') === -1 ? undefined : parseOptionalCoordinate(cell('longitude'), isValidLongitude),
    );

    notes.push(note || undefined);
    kinds.push(kind);
    uses.push(use);
    onAir.push(air);
    callsigns.push(callsign);
    latitudes.push(point.latitude);
    longitudes.push(point.longitude);
    const allstarNode = indexOf('allstar_node') === -1 ? undefined : parseLinkedNode(cell('allstar_node'));
    const echolinkNode = indexOf('echolink_node') === -1 ? undefined : parseLinkedNode(cell('echolink_node'));
    const irlpNode = indexOf('irlp_node') === -1 ? undefined : parseLinkedNode(cell('irlp_node'));
    const wiresNode = indexOf('wires_node') === -1 ? undefined : parseLinkedNode(cell('wires_node'));
    const presence = (column: (typeof presenceColumns)[number], node: string | undefined): boolean | undefined => {
      if (indexOf(column) === -1) {
        return node ? true : undefined;
      }

      return parseLinkedPresence(cell(column)) || Boolean(node);
    };

    linkedNodes.push(
      kind === 'repeater'
        ? normalizeLinkedNodes({
            allstarNode,
            echolinkNode,
            irlpNode,
            wiresNode,
            allstar: presence('allstar', allstarNode),
            echolink: presence('echolink', echolinkNode),
            irlp: presence('irlp', irlpNode),
            wires: presence('wires', wiresNode),
          })
        : {},
    );
    const recordText = (column: string): string | undefined => {
      if (indexOf(column) === -1) {
        return undefined;
      }

      return cell(column) || undefined;
    };

    sourceKeys.push(kind === 'repeater' ? recordText('source_key') : undefined);
    sourceFormats.push(kind === 'repeater' ? sourceFormatFromDb(recordText('source_format')) : undefined);
    cities.push(kind === 'repeater' ? recordText('city') : undefined);
    counties.push(kind === 'repeater' ? recordText('county') : undefined);
    states.push(kind === 'repeater' ? recordText('state') : undefined);
    countries.push(kind === 'repeater' ? recordText('country') : undefined);
    landmarks.push(kind === 'repeater' ? recordText('landmark') : undefined);
    modes.push(kind === 'repeater' ? recordText('modes') : undefined);
    lastUpdates.push(kind === 'repeater' ? recordText('last_update') : undefined);
  }

  const recordColumns: SavedChannelRecordColumns = {
    sourceKey: indexOf('source_key') !== -1,
    sourceFormat: indexOf('source_format') !== -1,
    city: indexOf('city') !== -1,
    county: indexOf('county') !== -1,
    state: indexOf('state') !== -1,
    country: indexOf('country') !== -1,
    landmark: indexOf('landmark') !== -1,
    modes: indexOf('modes') !== -1,
    lastUpdate: indexOf('last_update') !== -1,
  };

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
    linkedNodes,
    sourceKeys,
    sourceFormats,
    cities,
    counties,
    states,
    countries,
    landmarks,
    modes,
    lastUpdates,
    recordColumns,
    replaceLinkedNodes,
    replaceLinkedPresence,
  };
}

function parseOptionalCoordinate(raw: string, valid: (value: number) => boolean): number | undefined {
  const trimmed = raw.trim();

  if (!trimmed) {
    return undefined;
  }

  const value = Number(trimmed);

  return valid(value) ? value : undefined;
}

function parseSavedChannelKind(value: string): SavedChannelKind {
  return value.trim().toLowerCase() === 'repeater' ? 'repeater' : 'channel';
}
