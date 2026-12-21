import type { AprsStation } from '~/utils/aprs-stations';
import type { RadioStation } from '~/utils/antenna-station';
import { isMaidenheadGrid, maidenheadToLatLon } from '~/utils/maidenhead';
import type { MapPageLayerControlKey } from '~/utils/map-page-settings';
import type { SavedChannel } from '~/utils/saved-channels-db';
import type { StationLogMapPoint } from '~/utils/station-log-map';
import { matchesSavedChannelSearch } from '~/utils/saved-channels-db';

export type MapSearchEntryKind =
  | 'repeater'
  | 'channel'
  | 'contact'
  | 'station'
  | 'aprs'
  | 'grid';

export interface MapSearchEntry {
  kind: MapSearchEntryKind;
  id: string;
  label: string;
  sublabel?: string;
  coordinate?: [number, number];
  plottable: boolean;
  layer: MapPageLayerControlKey | 'grid';
}

export interface MapSearchIndexInput {
  repeaters: readonly SavedChannel[];
  channels: readonly SavedChannel[];
  contactPoints: readonly StationLogMapPoint[];
  stations: readonly RadioStation[];
  aprsStations: readonly AprsStation[];
}

function channelCoordinate(channel: SavedChannel): [number, number] | undefined {
  if (typeof channel.latitude !== 'number' || typeof channel.longitude !== 'number') {
    return undefined;
  }

  return [channel.longitude, channel.latitude];
}

function stationCoordinate(station: RadioStation): [number, number] | undefined {
  if (typeof station.latitude !== 'number' || typeof station.longitude !== 'number') {
    return undefined;
  }

  return [station.longitude, station.latitude];
}

export function buildMapSearchIndex(input: MapSearchIndexInput): MapSearchEntry[] {
  const entries: MapSearchEntry[] = [];

  for (const channel of input.repeaters) {
    const coordinate = channelCoordinate(channel);
    entries.push({
      kind: 'repeater',
      id: String(channel.id),
      label: channel.callsign?.trim() || channel.name?.trim() || 'Repeater',
      sublabel: channel.name?.trim(),
      coordinate,
      plottable: coordinate !== undefined,
      layer: 'repeaters',
    });
  }

  for (const channel of input.channels) {
    const coordinate = channelCoordinate(channel);
    entries.push({
      kind: 'channel',
      id: String(channel.id),
      label: channel.callsign?.trim() || channel.name?.trim() || 'Channel',
      sublabel: channel.name?.trim(),
      coordinate,
      plottable: coordinate !== undefined,
      layer: 'channels',
    });
  }

  for (const point of input.contactPoints) {
    const [first] = point.qsos;
    const label = first?.theirCallsign ?? point.grid ?? 'Contact';

    entries.push({
      kind: 'contact',
      id: point.locationKey,
      label,
      sublabel: point.grid,
      coordinate: [point.longitude, point.latitude],
      plottable: true,
      layer: 'log',
    });
  }

  for (const station of input.stations) {
    const coordinate = stationCoordinate(station);
    entries.push({
      kind: 'station',
      id: station.id,
      label: station.nickname,
      sublabel: undefined,
      coordinate,
      plottable: coordinate !== undefined,
      layer: 'stations',
    });
  }

  for (const station of input.aprsStations) {
    entries.push({
      kind: 'aprs',
      id: station.callsign,
      label: station.callsign,
      sublabel: station.comment?.value,
      coordinate: [station.longitude, station.latitude],
      plottable: true,
      layer: 'aprs',
    });
  }

  return entries;
}

export function parseGridSearchQuery(query: string): string | undefined {
  const normalized = query.trim().toUpperCase();

  if (!isMaidenheadGrid(normalized)) {
    return undefined;
  }

  return normalized;
}

function entryMatches(entry: MapSearchEntry, query: string): number {
  const needle = query.trim().toLowerCase();

  if (!needle) {
    return 0;
  }

  const label = entry.label.toLowerCase();
  const sub = entry.sublabel?.toLowerCase() ?? '';

  if (label.startsWith(needle)) {
    return 100;
  }

  if (label.includes(needle)) {
    return 80;
  }

  if (sub.startsWith(needle)) {
    return 60;
  }

  if (sub.includes(needle)) {
    return 40;
  }

  if (entry.kind === 'repeater' || entry.kind === 'channel') {
    const channel = { callsign: entry.label, name: entry.sublabel } as SavedChannel;

    if (matchesSavedChannelSearch(channel, needle)) {
      return 50;
    }
  }

  return 0;
}

export function searchMap(index: readonly MapSearchEntry[], query: string, limit = 8): MapSearchEntry[] {
  const trimmed = query.trim();

  if (!trimmed) {
    return [];
  }

  const grid = parseGridSearchQuery(trimmed);
  const results: Array<{ entry: MapSearchEntry; score: number }> = [];

  for (const entry of index) {
    const score = entryMatches(entry, trimmed);

    if (score > 0) {
      results.push({ entry, score });
    }
  }

  results.sort((left, right) => right.score - left.score || left.entry.label.localeCompare(right.entry.label));

  const matches = results.slice(0, limit).map((row) => row.entry);

  if (grid && matches.length < limit) {
    const point = maidenheadToLatLon(grid);

    if (point) {
      matches.unshift({
        kind: 'grid',
        id: grid,
        label: grid,
        sublabel: 'Go to grid',
        coordinate: [point.longitude, point.latitude],
        plottable: true,
        layer: 'grid',
      });
    }
  }

  return matches.slice(0, limit);
}
