import {
  APRS_LAST_HEARD_DEFAULT_MS,
  parseAprsHiddenTypes,
  parseAprsLastHeardMs,
  parseAprsHeardFilter,
  type AprsHeardFilter,
  type AprsLastHeardMs,
  type AprsStationType,
} from '~/utils/aprs-type-filter';

function parseMapAprsHeard(value: unknown): AprsHeardFilter {
  return parseAprsHeardFilter(value);
}

export const MAP_PAGE_SETTINGS_STORAGE_KEY = 'ham-radio-map';

/** Select every stored library group (not built-in Weather, FRS, or GMRS). */
export const MAP_PAGE_ALL_STORED_GROUPS = 'all-stored';

export interface MapPageCamera {
  longitude: number;
  latitude: number;
  zoom: number;
}

export type MapPageGroupSelection = typeof MAP_PAGE_ALL_STORED_GROUPS | string[];

export interface MapPageSettings {
  repeaters: boolean;
  channels: boolean;
  log: boolean;
  stations: boolean;
  trips: boolean;
  /** Heard APRS stations. Separate from the station-library layer. */
  aprs: boolean;
  /** Global APRS station-type visibility on the Map page (hidden types). */
  aprsHiddenTypes: AprsStationType[];
  aprsHeard: AprsHeardFilter;
  aprsLastHeardMs: AprsLastHeardMs;
  groupSelection: MapPageGroupSelection;
  camera?: MapPageCamera;
}

export const DEFAULT_MAP_PAGE_SETTINGS: MapPageSettings = {
  repeaters: true,
  channels: true,
  log: true,
  stations: true,
  trips: true,
  aprs: false,
  aprsHiddenTypes: [],
  aprsHeard: 'any',
  aprsLastHeardMs: APRS_LAST_HEARD_DEFAULT_MS,
  groupSelection: MAP_PAGE_ALL_STORED_GROUPS,
};

/** Layer checkboxes, in the order shown on the Map page. APRS stays before Stations. */
export const MAP_PAGE_LAYER_CONTROLS = [
  { key: 'repeaters', label: 'Repeaters' },
  { key: 'channels', label: 'Channels' },
  { key: 'log', label: 'Contacts' },
  { key: 'aprs', label: 'APRS' },
  { key: 'stations', label: 'Stations' },
  { key: 'trips', label: 'Trips' },
] as const;

export type MapPageLayerControlKey = (typeof MAP_PAGE_LAYER_CONTROLS)[number]['key'];

export function resetMapPageLayers(settings: MapPageSettings): MapPageSettings {
  return {
    ...settings,
    repeaters: DEFAULT_MAP_PAGE_SETTINGS.repeaters,
    channels: DEFAULT_MAP_PAGE_SETTINGS.channels,
    log: DEFAULT_MAP_PAGE_SETTINGS.log,
    stations: DEFAULT_MAP_PAGE_SETTINGS.stations,
    trips: DEFAULT_MAP_PAGE_SETTINGS.trips,
    aprs: DEFAULT_MAP_PAGE_SETTINGS.aprs,
  };
}

export function mapTripSelectorLabel(selection: MapPageGroupSelection, storedTripCount: number): string {
  if (selection === MAP_PAGE_ALL_STORED_GROUPS) {
    return `Trips: All stored (${storedTripCount})`;
  }

  const count = selection.length;

  return count === 1 ? 'Trips: 1 selected' : `Trips: ${count} selected`;
}

/** The group menu chooses which trip is drawn. It is shown only while Trips is on. */
export function mapTripSelectorVisible(tripsEnabled: boolean): boolean {
  return tripsEnabled === true;
}

/**
 * Group menu updates apply only while the trip selector is visible.
 * Hiding the menu keeps the current selection, including a single trip id.
 */
export function nextMapPageGroupSelection(options: {
  current: MapPageGroupSelection;
  tripsEnabled: boolean;
  proposedIds: readonly string[];
  storedGroupIds: readonly string[];
}): MapPageGroupSelection {
  if (!mapTripSelectorVisible(options.tripsEnabled)) {
    return options.current;
  }

  const allSelected =
    options.proposedIds.length === options.storedGroupIds.length &&
    options.storedGroupIds.every((groupId) => options.proposedIds.includes(groupId));

  return allSelected ? MAP_PAGE_ALL_STORED_GROUPS : [...options.proposedIds];
}

export function parseMapPageCamera(value: unknown): MapPageCamera | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }

  const record = value as { longitude?: unknown; latitude?: unknown; zoom?: unknown };
  const longitude = record.longitude;
  const latitude = record.latitude;
  const zoom = record.zoom;

  if (
    typeof longitude !== 'number' ||
    typeof latitude !== 'number' ||
    typeof zoom !== 'number' ||
    !Number.isFinite(longitude) ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(zoom)
  ) {
    return undefined;
  }

  if (latitude < -90 || latitude > 90 || zoom < 0 || zoom > 22) {
    return undefined;
  }

  return { longitude, latitude, zoom };
}

export function parseMapPageGroupSelection(value: unknown): MapPageGroupSelection {
  if (value === MAP_PAGE_ALL_STORED_GROUPS) {
    return MAP_PAGE_ALL_STORED_GROUPS;
  }

  if (!Array.isArray(value)) {
    return MAP_PAGE_ALL_STORED_GROUPS;
  }

  return value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
}

export function parseMapPageSettings(raw: string | null): MapPageSettings {
  if (!raw) {
    return { ...DEFAULT_MAP_PAGE_SETTINGS };
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_MAP_PAGE_SETTINGS };
    }

    const record = parsed as {
      repeaters?: unknown;
      channels?: unknown;
      log?: unknown;
      stations?: unknown;
      trips?: unknown;
      aprs?: unknown;
      aprsHiddenTypes?: unknown;
      aprsHeard?: unknown;
      aprsLastHeardMs?: unknown;
      groupSelection?: unknown;
      groupIds?: unknown;
      camera?: unknown;
    };

    const camera = parseMapPageCamera(record.camera);
    const groupSelection = parseMapPageGroupSelection(record.groupSelection ?? record.groupIds);

    return {
      repeaters: record.repeaters !== false,
      channels: record.channels !== false,
      log: record.log !== false,
      stations: record.stations !== false,
      trips: record.trips !== false,
      aprs: record.aprs === true,
      aprsHiddenTypes: parseAprsHiddenTypes(record.aprsHiddenTypes),
      aprsHeard: parseMapAprsHeard(record.aprsHeard),
      aprsLastHeardMs:
        record.aprsLastHeardMs === undefined
          ? APRS_LAST_HEARD_DEFAULT_MS
          : parseAprsLastHeardMs(record.aprsLastHeardMs),
      groupSelection,
      ...(camera ? { camera } : {}),
    };
  } catch {
    return { ...DEFAULT_MAP_PAGE_SETTINGS };
  }
}

export function serializeMapPageSettings(settings: MapPageSettings): string {
  const camera = parseMapPageCamera(settings.camera);
  const groupSelection = parseMapPageGroupSelection(settings.groupSelection);

  return JSON.stringify({
    repeaters: settings.repeaters === true,
    channels: settings.channels === true,
    log: settings.log === true,
    stations: settings.stations === true,
    trips: settings.trips === true,
    aprs: settings.aprs === true,
    aprsHiddenTypes: parseAprsHiddenTypes(settings.aprsHiddenTypes),
    aprsHeard: parseMapAprsHeard(settings.aprsHeard),
    aprsLastHeardMs: parseAprsLastHeardMs(settings.aprsLastHeardMs),
    groupSelection,
    ...(camera ? { camera } : {}),
  });
}

export function readMapPageSettings(): MapPageSettings {
  if (!import.meta.client) {
    return { ...DEFAULT_MAP_PAGE_SETTINGS };
  }

  try {
    return parseMapPageSettings(localStorage.getItem(MAP_PAGE_SETTINGS_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_MAP_PAGE_SETTINGS };
  }
}

export function writeMapPageSettings(settings: MapPageSettings): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(MAP_PAGE_SETTINGS_STORAGE_KEY, serializeMapPageSettings(settings));
}
