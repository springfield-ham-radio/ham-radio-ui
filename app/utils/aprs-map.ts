import type { CircleLayerSpecification, SymbolLayerSpecification } from 'maplibre-gl';
import { formatAx25Call, canonicalAx25Call } from '~/utils/aprs-ax25';
import type { SavedRadioAprsBeacon } from '~/utils/aprs-beacon';
import {
  formatAprsBeaconSummaryPosition,
  resolveAprsBeaconStationPoint,
  resolveBeaconForSend,
} from '~/utils/aprs-beacon-location';
import type { StationAntennaStore } from '~/utils/antenna-station';
import type { TimeDisplaySettings } from '~/utils/time-display';
import { formatDateTime, tooltip } from '~/utils/time-format';
import {
  APRS_STATION_DIGI_MARKER_COLOR,
  APRS_STATION_DIRECT_MARKER_COLOR,
  APRS_STATION_STALE_OPACITY,
  aprsHeardPopupLine,
  aprsMapHeardProperty,
  aprsStationHeardStatus,
  isAprsStationStale,
} from '~/utils/aprs-heard';
import { expireDayLabel } from '~/utils/aprs-station-ui';
import type { AprsStation } from '~/utils/aprs-stations';

/**
 * Fill for a plotted station with no RF heard-path yet (a frame we transmitted).
 * Not `#0f766e`: that teal is the Map page “Other stations” pin.
 */
export const APRS_STATION_SENT_MARKER_COLOR = '#78716c';

/** Marker color used when the APRS map has that callsign selected. */
export const APRS_STATION_SELECTED_COLOR = '#c2410c';

/** Fill for this radio’s manual beacon position (not a heard station). */
export const APRS_OWN_BEACON_MARKER_COLOR = '#2563eb';

/** Accent ring for the own-beacon marker. */
export const APRS_OWN_BEACON_RING_COLOR = '#fbbf24';

export const APRS_MAP_HEARD_LEGEND_FOOTNOTE =
  'A digipeater that repeats without marking the path still shows as direct.';

/** Map marker and label opacity when `stale` is set and the pin is not selected. */
export function aprsStationStalePaintOpacity(): NonNullable<CircleLayerSpecification['paint']>['circle-opacity'] {
  return [
    'case',
    ['==', ['get', 'selected'], 1],
    1,
    ['==', ['get', 'stale'], 1],
    APRS_STATION_STALE_OPACITY,
    1,
  ];
}

/**
 * Circle paint shared by the APRS tab map and the main Map APRS layer.
 *
 * Selected stations are larger and use the selected color. A feature with
 * `selected` 0 keeps the default marker.
 */
export function aprsStationCirclePaint(): NonNullable<CircleLayerSpecification['paint']> {
  const staleOpacity = aprsStationStalePaintOpacity();

  return {
    'circle-radius': ['case', ['==', ['get', 'selected'], 1], 8, 6],
    'circle-color': [
      'case',
      ['==', ['get', 'selected'], 1],
      APRS_STATION_SELECTED_COLOR,
      ['==', ['get', 'heard'], 'direct'],
      APRS_STATION_DIRECT_MARKER_COLOR,
      ['==', ['get', 'heard'], 'digi'],
      APRS_STATION_DIGI_MARKER_COLOR,
      APRS_STATION_SENT_MARKER_COLOR,
    ],
    'circle-opacity': staleOpacity,
    'circle-stroke-width': 2,
    'circle-stroke-color': '#ffffff',
    'circle-stroke-opacity': staleOpacity,
  };
}

/** Own-beacon marker: larger fill with an accent outline so it stands apart from heard traffic. */
export function aprsOwnBeaconCirclePaint(): NonNullable<CircleLayerSpecification['paint']> {
  return {
    'circle-radius': 9,
    'circle-color': APRS_OWN_BEACON_MARKER_COLOR,
    'circle-stroke-width': 3,
    'circle-stroke-color': APRS_OWN_BEACON_RING_COLOR,
  };
}

/** Callsign label under the station marker. */
export function aprsStationLabelLayout(): NonNullable<SymbolLayerSpecification['layout']> {
  return {
    'text-field': ['get', 'callsign'],
    'text-font': ['Noto Sans Bold'],
    'text-size': [
      'interpolate',
      ['linear'],
      ['zoom'],
      8,
      ['case', ['==', ['get', 'selected'], 1], 14, 12],
      12,
      ['case', ['==', ['get', 'selected'], 1], 16, 14],
      16,
      ['case', ['==', ['get', 'selected'], 1], 18, 16],
    ],
    'text-offset': [0, 1.4],
    'text-anchor': 'top',
  };
}

export function aprsStationLabelPaint(): NonNullable<SymbolLayerSpecification['paint']> {
  return {
    'text-color': '#f8fafc',
    'text-halo-color': '#0f172a',
    'text-halo-width': ['case', ['==', ['get', 'selected'], 1], 2, 1.75],
    'text-halo-blur': 0,
    'text-opacity': aprsStationStalePaintOpacity(),
  };
}

export interface AprsMapFeatureProperties {
  callsign: string;
  label: string;
  lastHeardAt: string;
  /** 1 when this callsign is the selected station. */
  selected: 0 | 1;
  /** MapLibre paint key: direct, digi, or none. */
  heard: 'direct' | 'digi' | 'none';
  /** Non-color marker shape glyph (direct ●, digi ◆, other ▲). */
  markerGlyph: string;
  /** 1 when last heard is older than 24 hours (not applied to the own-beacon layer). */
  stale: 0 | 1;
}

export function aprsMapMarkerGlyph(heard: 'direct' | 'digi' | 'none', ownBeacon = false): string {
  if (ownBeacon) {
    return '◎';
  }

  if (heard === 'direct') {
    return '●';
  }

  if (heard === 'digi') {
    return '◆';
  }

  return '▲';
}

export interface AprsMapFeature {
  type: 'Feature';
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: AprsMapFeatureProperties;
}

export interface AprsMapFeatureCollection {
  type: 'FeatureCollection';
  features: AprsMapFeature[];
}

export interface AprsMapBounds {
  minLongitude: number;
  minLatitude: number;
  maxLongitude: number;
  maxLatitude: number;
}

export interface AprsMapOwnBeaconPosition {
  callsign: string;
  latitude: number;
  longitude: number;
  label: string;
}

/**
 * A station position can be drawn only when the decoder produced finite coordinates.
 *
 * Mic-E ambiguity, missing positions, and object reports are not filled in here.
 */
export function isPlottableAprsPosition(position: { latitude: number; longitude: number } | undefined): boolean {
  if (!position) {
    return false;
  }

  const { latitude, longitude } = position;

  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * One point per callsign that has its own decoded position.
 *
 * A later packet updates that point. An object position on the station is not plotted.
 */
export function aprsMapFeatures(
  stations: readonly AprsStation[],
  selectedCall?: string,
  nowMs: number = Date.now(),
): AprsMapFeatureCollection {
  const features: AprsMapFeature[] = [];
  const seen = new Set<string>();

  for (const station of stations) {
    const position = station.position?.value;

    if (seen.has(station.callsign) || !isPlottableAprsPosition(position) || !position) {
      continue;
    }

    seen.add(station.callsign);
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [position.longitude, position.latitude],
      },
      properties: {
        callsign: station.callsign,
        label: position.label,
        lastHeardAt: station.position?.heardAt ?? station.lastHeardAt,
        selected: station.callsign === selectedCall ? 1 : 0,
        heard: aprsMapHeardProperty(aprsStationHeardStatus(station, nowMs)),
        markerGlyph: aprsMapMarkerGlyph(aprsMapHeardProperty(aprsStationHeardStatus(station, nowMs))),
        stale: isAprsStationStale(station.lastHeardAt, nowMs) ? 1 : 0,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

/**
 * Position for **My callsign** on the map: saved `aprsBeacon` first, otherwise station prefill.
 * Omitted when there is no valid latitude and longitude or My callsign is not a valid AX.25 call.
 */
export function resolveAprsMapOwnBeaconPosition(
  mine: string,
  stored: SavedRadioAprsBeacon | undefined,
  store: StationAntennaStore,
  stationId?: string,
): AprsMapOwnBeaconPosition | undefined {
  const source = canonicalAx25Call(mine.trim());

  if (!source) {
    return undefined;
  }

  const callsign = formatAx25Call(source);
  let latitude: number | undefined;
  let longitude: number | undefined;
  const stationPoint = resolveAprsBeaconStationPoint(store, stationId);

  if (stored) {
    const resolved = resolveBeaconForSend(stored, stationPoint);

    if (resolved && isPlottableAprsPosition(resolved)) {
      latitude = resolved.latitude;
      longitude = resolved.longitude;
    }
  } else if (stationPoint && isPlottableAprsPosition(stationPoint)) {
    latitude = stationPoint.latitude;
    longitude = stationPoint.longitude;
  }

  if (latitude === undefined || longitude === undefined) {
    return undefined;
  }

  return {
    callsign,
    latitude,
    longitude,
    label: formatAprsBeaconSummaryPosition(latitude, longitude),
  };
}

/**
 * Map feature for this radio’s beacon. Not folded into heard stations.
 */
export function aprsMapOwnBeaconFeature(position: AprsMapOwnBeaconPosition | undefined): AprsMapFeature | undefined {
  if (!position || !isPlottableAprsPosition(position)) {
    return undefined;
  }

  return {
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [position.longitude, position.latitude],
    },
    properties: {
      callsign: position.callsign,
      label: position.label,
      lastHeardAt: '',
      selected: 0,
      heard: 'none',
      markerGlyph: aprsMapMarkerGlyph('none', true),
      stale: 0,
    },
  };
}

export function aprsMapMarkerShapeLayout(): NonNullable<SymbolLayerSpecification['layout']> {
  return {
    'text-field': ['get', 'markerGlyph'],
    'text-font': ['Noto Sans Bold'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 8, 14, 14, 18],
    'text-allow-overlap': true,
    'text-ignore-placement': true,
  };
}

export function aprsMapMarkerShapePaint(): NonNullable<SymbolLayerSpecification['paint']> {
  return {
    'text-color': '#f8fafc',
    'text-halo-color': '#0f172a',
    'text-halo-width': 1.5,
    'text-opacity': aprsStationStalePaintOpacity(),
  };
}

function extendBounds(
  bounds: AprsMapBounds | undefined,
  longitude: number,
  latitude: number,
): AprsMapBounds {
  if (!bounds) {
    return { minLongitude: longitude, minLatitude: latitude, maxLongitude: longitude, maxLatitude: latitude };
  }

  return {
    minLongitude: Math.min(bounds.minLongitude, longitude),
    minLatitude: Math.min(bounds.minLatitude, latitude),
    maxLongitude: Math.max(bounds.maxLongitude, longitude),
    maxLatitude: Math.max(bounds.maxLatitude, latitude),
  };
}

export function aprsMapBounds(
  collection: AprsMapFeatureCollection,
  ownBeacon?: Pick<AprsMapOwnBeaconPosition, 'latitude' | 'longitude'>,
): AprsMapBounds | undefined {
  let minLongitude: number | undefined;
  let minLatitude: number | undefined;
  let maxLongitude: number | undefined;
  let maxLatitude: number | undefined;

  for (const feature of collection.features) {
    const [longitude, latitude] = feature.geometry.coordinates;
    minLongitude = minLongitude === undefined ? longitude : Math.min(minLongitude, longitude);
    minLatitude = minLatitude === undefined ? latitude : Math.min(minLatitude, latitude);
    maxLongitude = maxLongitude === undefined ? longitude : Math.max(maxLongitude, longitude);
    maxLatitude = maxLatitude === undefined ? latitude : Math.max(maxLatitude, latitude);
  }

  if (ownBeacon && isPlottableAprsPosition(ownBeacon)) {
    const extended = extendBounds(
      minLongitude === undefined || minLatitude === undefined || maxLongitude === undefined || maxLatitude === undefined
        ? undefined
        : { minLongitude, minLatitude, maxLongitude, maxLatitude },
      ownBeacon.longitude,
      ownBeacon.latitude,
    );

    return extended;
  }

  if (minLongitude === undefined || minLatitude === undefined || maxLongitude === undefined || maxLatitude === undefined) {
    return undefined;
  }

  return { minLongitude, minLatitude, maxLongitude, maxLatitude };
}

export function aprsMapUnlocatedCount(stations: readonly AprsStation[]): number {
  return stations.filter((station) => !isPlottableAprsPosition(station.position?.value)).length;
}

export interface AprsMapCaptionInput {
  plottedCount: number;
  heardPlottedCount: number;
  hasOwnBeacon: boolean;
  unlocatedCount: number;
}

/** Station count under the APRS tab map (heard stations plus optional own-beacon pin). */
export function aprsMapCaption(input: AprsMapCaptionInput): string {
  const unlocatedSuffix = input.unlocatedCount > 0 ? ` · ${input.unlocatedCount} without a position` : '';

  return `${input.plottedCount} on the map${unlocatedSuffix}.`;
}

export interface AprsMapHelpRetention {
  expireEnabled: boolean;
  expireDays: number;
}

function aprsSavedStationRetentionText(retention: AprsMapHelpRetention): string {
  if (!retention.expireEnabled) {
    return 'Saved stations are never removed automatically.';
  }

  return `Saved stations are removed after ${expireDayLabel(retention.expireDays)} unheard.`;
}

/** Map-specific notes for the help icon beside the station count. */
export function aprsMapHelpText(input: AprsMapCaptionInput, retention: AprsMapHelpRetention): string {
  const saved = `Includes stations saved from earlier sessions. ${aprsSavedStationRetentionText(retention)} The radio does not export its stored station list.`;
  let session: string;

  if (!input.hasOwnBeacon) {
    session = saved;
  } else if (input.heardPlottedCount === 0) {
    session = `Includes this radio’s beacon position. ${saved}`;
  } else {
    session = `Includes this radio’s beacon. ${saved}`;
  }

  return `${session} ${APRS_MAP_HEARD_LEGEND_FOOTNOTE}`;
}

export type AprsMapClickResult =
  | { kind: 'select'; callsign: string }
  | { kind: 'own-beacon' }
  | { kind: 'dismiss' };

/**
 * Heard stations open the details card. The own-beacon pin is not a heard station,
 * so a click there leaves the card as-is. Empty map clicks dismiss.
 */
export function aprsMapClickResult(input: {
  heardCallsign?: string;
  ownBeaconHit: boolean;
}): AprsMapClickResult {
  if (typeof input.heardCallsign === 'string' && input.heardCallsign.length > 0) {
    return { kind: 'select', callsign: input.heardCallsign };
  }

  if (input.ownBeaconHit) {
    return { kind: 'own-beacon' };
  }

  return { kind: 'dismiss' };
}

export type AprsMapDetailsEvent =
  | { type: 'choose'; callsign: string }
  | { type: 'dismiss' }
  | { type: 'retain'; callsigns: readonly string[] };

/**
 * Which station's map details card is open.
 *
 * Row highlight and marker selection are separate; this tracks only the popup.
 */
/** Clears map/list selection and the details popup after an empty-map dismiss. */
export function aprsMapDismissSelection(detailsCall: string | undefined): {
  selectedCall: undefined;
  detailsCall: undefined;
} {
  return {
    selectedCall: undefined,
    detailsCall: aprsMapDetailsCall(detailsCall, { type: 'dismiss' }),
  };
}

/**
 * Keeps the current selection while it stays in the list; drops an explicit pick
 * when cleared. Does not auto-select the first row.
 */
export function aprsMapSelectedCallAfterListChange(
  selectedCall: string | undefined,
  callsigns: readonly string[],
): string | undefined {
  if (!selectedCall) {
    return undefined;
  }

  if (callsigns.includes(selectedCall)) {
    return selectedCall;
  }

  return callsigns[0];
}

export function aprsMapDetailsCall(
  open: string | undefined,
  event: AprsMapDetailsEvent,
): string | undefined {
  if (event.type === 'choose') {
    return event.callsign;
  }

  if (event.type === 'dismiss') {
    return undefined;
  }

  if (!open) {
    return undefined;
  }

  return event.callsigns.includes(open) ? open : undefined;
}

export interface MapPopupLine {
  text: string;
  title?: string;
}

/**
 * Lines for the selected marker. Omitted when that field was not decoded.
 */
export function aprsMapPopupLines(
  station: AprsStation,
  timeDisplay: TimeDisplaySettings,
  nowMs: number = Date.now(),
  timeZone?: string,
): MapPopupLine[] {
  const lines: MapPopupLine[] = [{ text: station.callsign }];

  if (station.position) {
    lines.push({ text: station.position.value.label });
  }

  const heardLine = aprsHeardPopupLine(station, nowMs);

  if (heardLine) {
    lines.push({ text: heardLine });
  }

  lines.push({
    text: `Last heard ${formatDateTime(station.lastHeardAt, timeDisplay, { seconds: true, timeZone })}`,
    title: tooltip(station.lastHeardAt, timeDisplay, { timeZone }),
  });

  if (station.positionComment) {
    lines.push({ text: station.positionComment.value });
  }

  if (station.comment) {
    lines.push({ text: station.comment.value });
  }

  if (station.courseDegrees) {
    lines.push({ text: `Course ${station.courseDegrees.value}°` });
  }

  if (station.speedKnots) {
    lines.push({ text: `Speed ${station.speedKnots.value.toFixed(0)} kn` });
  }

  if (station.altitude) {
    lines.push({ text: `Altitude ${station.altitude.value}` });
  }

  if (station.statusText) {
    lines.push({ text: station.statusText.value });
  }

  if (station.message) {
    lines.push({ text: `Message ${station.message.value.addressee}: ${station.message.value.text}` });
  }

  return lines;
}
