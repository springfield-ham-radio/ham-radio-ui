import type { CircleLayerSpecification, Map as MapLibreMap, SymbolLayerSpecification } from 'maplibre-gl';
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
import { aprsStationType } from '~/utils/aprs-station-row';
import type { AprsStationType } from '~/utils/aprs-type-filter';
import { callsignMapLabelText } from '~/utils/callsign-names-display';
import type { CallsignNameKind } from '~/utils/callsign-names-db';
import { aprsEntryDisplayName, type AprsStation } from '~/utils/aprs-stations';
import { alphaMaskToSdf } from '~/utils/map-marker-images';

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
export const APRS_MAP_MARKER_OUTLINE_DARK = '#ffffff';
export const APRS_MAP_MARKER_OUTLINE_LIGHT = '#1f2937';

/** Theme outline for heard stations (selected pins keep this stroke as well as the selected fill). */
export function aprsMapMarkerOutlineColor(darkBasemap: boolean): string {
  return darkBasemap ? APRS_MAP_MARKER_OUTLINE_DARK : APRS_MAP_MARKER_OUTLINE_LIGHT;
}

export function aprsStationCirclePaint(outlineColor = APRS_MAP_MARKER_OUTLINE_DARK): NonNullable<CircleLayerSpecification['paint']> {
  const staleOpacity = aprsStationStalePaintOpacity();
  const outline: NonNullable<CircleLayerSpecification['paint']>['circle-stroke-color'] = outlineColor;

  return {
    'circle-radius': [
      'interpolate',
      ['linear'],
      ['zoom'],
      8,
      ['case', ['==', ['get', 'selected'], 1], 10, 8],
      14,
      ['case', ['==', ['get', 'selected'], 1], 11, 9],
    ],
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
    'circle-stroke-width': ['case', ['==', ['get', 'selected'], 1], 3, 2],
    'circle-stroke-color': outline,
    'circle-stroke-opacity': staleOpacity,
  };
}

/** Selected-station halo ring behind the marker; the marker keeps its own theme outline inside it. */
export function aprsStationSelectedHaloPaint(): NonNullable<CircleLayerSpecification['paint']> {
  const selected = ['==', ['get', 'selected'], 1];

  return {
    'circle-radius': [
      'interpolate',
      ['linear'],
      ['zoom'],
      8,
      15,
      14,
      17,
    ],
    'circle-color': APRS_STATION_SELECTED_COLOR,
    'circle-opacity': ['case', selected, 0.3, 0],
    'circle-stroke-width': ['case', selected, 2.5, 0],
    'circle-stroke-color': APRS_STATION_SELECTED_COLOR,
    'circle-stroke-opacity': ['case', selected, 1, 0],
  };
}

/** MapLibre draws `circle-stroke-width` outside `circle-radius`, so each ring starts where the inner one ends. */
const APRS_OWN_BEACON_CORE_RADIUS = 9;
const APRS_OWN_BEACON_AMBER_WIDTH = 3;
const APRS_OWN_BEACON_OUTLINE_WIDTH = 2;

export function aprsOwnBeaconFillPaint(): NonNullable<CircleLayerSpecification['paint']> {
  return {
    'circle-radius': APRS_OWN_BEACON_CORE_RADIUS,
    'circle-color': APRS_OWN_BEACON_MARKER_COLOR,
    'circle-stroke-width': 0,
  };
}

export function aprsOwnBeaconAmberRingPaint(): NonNullable<CircleLayerSpecification['paint']> {
  return {
    'circle-radius': APRS_OWN_BEACON_CORE_RADIUS,
    'circle-color': 'rgba(0,0,0,0)',
    'circle-stroke-width': APRS_OWN_BEACON_AMBER_WIDTH,
    'circle-stroke-color': APRS_OWN_BEACON_RING_COLOR,
  };
}

/** Theme outline drawn outside the amber ring (not counted in type filters). */
export function aprsOwnBeaconThemeOutlinePaint(outlineColor: string): NonNullable<CircleLayerSpecification['paint']> {
  return {
    'circle-radius': APRS_OWN_BEACON_CORE_RADIUS + APRS_OWN_BEACON_AMBER_WIDTH,
    'circle-color': 'rgba(0,0,0,0)',
    'circle-stroke-width': APRS_OWN_BEACON_OUTLINE_WIDTH,
    'circle-stroke-color': outlineColor,
  };
}

const APRS_STATION_LABEL_TEXT_SIZE: NonNullable<SymbolLayerSpecification['layout']>['text-size'] = [
  'interpolate',
  ['linear'],
  ['zoom'],
  8,
  ['case', ['==', ['get', 'selected'], 1], 14, 12],
  12,
  ['case', ['==', ['get', 'selected'], 1], 16, 14],
  16,
  ['case', ['==', ['get', 'selected'], 1], 18, 16],
];

/** Entry label under the station marker (callsign or object name). */
export function aprsStationLabelLayout(): NonNullable<SymbolLayerSpecification['layout']> {
  return {
    'text-field': ['get', 'label'],
    'text-font': ['Noto Sans Bold'],
    'text-size': APRS_STATION_LABEL_TEXT_SIZE,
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

export const APRS_MAP_LABEL_PILL_IMAGE_ID = 'aprs-label-pill';

const APRS_LABEL_PILL_WIDTH = 128;
const APRS_LABEL_PILL_HEIGHT = 48;
const APRS_LABEL_PILL_RADIUS = 8;

/** Stretchable rounded rect for operator-name map labels (dark fill + subtle border). */
export function aprsMapLabelPillImage(): {
  width: number;
  height: number;
  data: Uint8Array;
  stretchX: [number, number][];
  stretchY: [number, number][];
  content: [number, number, number, number];
} {
  const width = APRS_LABEL_PILL_WIDTH;
  const height = APRS_LABEL_PILL_HEIGHT;
  const data = new Uint8Array(width * height * 4);
  const fill = { r: 12, g: 12, b: 16, a: 235 };
  const border = { r: 248, g: 250, b: 252, a: 140 };
  const r = APRS_LABEL_PILL_RADIUS;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const insetX = Math.min(x, width - 1 - x);
      const insetY = Math.min(y, height - 1 - y);
      const inset = Math.min(insetX, insetY);

      if (inset >= r) {
        const offset = (y * width + x) * 4;
        const edge = insetX < 2 || insetY < 2;
        const color = edge ? border : fill;

        data[offset] = color.r;
        data[offset + 1] = color.g;
        data[offset + 2] = color.b;
        data[offset + 3] = color.a;
        continue;
      }

      const cornerX = insetX < r ? (insetX < x ? r : width - r - 1) : x;
      const cornerY = insetY < r ? (insetY < y ? r : height - r - 1) : y;
      const dx = x - cornerX;
      const dy = y - cornerY;

      if (Math.hypot(dx, dy) > r) {
        continue;
      }

      const offset = (y * width + x) * 4;
      const edge = r - Math.hypot(dx, dy) < 2;
      const color = edge ? border : fill;

      data[offset] = color.r;
      data[offset + 1] = color.g;
      data[offset + 2] = color.b;
      data[offset + 3] = color.a;
    }
  }

  const pad = r + 2;

  return {
    width,
    height,
    data,
    stretchX: [[pad, width - pad]],
    stretchY: [[pad, height - pad]],
    content: [pad, pad, width - pad, height - pad],
  };
}

export function aprsStationLabelPillLayout(): NonNullable<SymbolLayerSpecification['layout']> {
  return {
    'icon-image': APRS_MAP_LABEL_PILL_IMAGE_ID,
    'icon-text-fit': 'both',
    'icon-text-fit-padding': [4, 6, 4, 6],
    'text-field': ['get', 'label'],
    'text-font': ['Noto Sans Bold'],
    'text-size': APRS_STATION_LABEL_TEXT_SIZE,
    'text-offset': [0, 1.4],
    'text-anchor': 'top',
    'text-max-width': 18,
  };
}

export function aprsStationLabelPillPaint(): NonNullable<SymbolLayerSpecification['paint']> {
  return {
    'text-color': '#f8fafc',
    'text-halo-width': 0,
    'text-halo-blur': 0,
    'text-opacity': aprsStationStalePaintOpacity(),
    'icon-opacity': aprsStationStalePaintOpacity(),
  };
}

/** MapLibre layer filter: plain halo labels (no operator name pill). */
export const APRS_MAP_LABEL_PLAIN_FILTER: NonNullable<SymbolLayerSpecification['filter']> = [
  'any',
  ['==', ['get', 'labelPill'], 0],
  ['!', ['has', 'labelPill']],
];

/** MapLibre layer filter: dark pill labels with operator first name. */
export const APRS_MAP_LABEL_PILL_FILTER: NonNullable<SymbolLayerSpecification['filter']> = [
  '==',
  ['get', 'labelPill'],
  1,
];

export type AprsMapLabelResolver = (
  station: AprsStation,
  defaultLabel: string,
) => { operatorName: string; operatorKind?: CallsignNameKind | null } | undefined;

export interface AprsMapFeatureProperties {
  callsign: string;
  label: string;
  /** 1 when the label uses the dark operator-name pill style. */
  labelPill: 0 | 1;
  lastHeardAt: string;
  /** 1 when this callsign is the selected station. */
  selected: 0 | 1;
  /** MapLibre paint key: direct, digi, or none. */
  heard: 'direct' | 'digi' | 'none';
  /** White glyph id drawn on the heard-path fill (type shape, or own-beacon ring). */
  markerIcon: AprsMapMarkerShape;
  stationType: AprsStationType | 'own';
  /** 1 when last heard is older than 24 hours (not applied to the own-beacon layer). */
  stale: 0 | 1;
}

export type AprsMapMarkerShape =
  | 'aprs-type-mobile'
  | 'aprs-type-fixed'
  | 'aprs-type-wx'
  | 'aprs-type-digi'
  | 'aprs-type-igate'
  | 'aprs-type-object'
  | 'aprs-type-other'
  | 'aprs-shape-own';

export const APRS_MAP_MARKER_SHAPES: readonly AprsMapMarkerShape[] = [
  'aprs-type-mobile',
  'aprs-type-fixed',
  'aprs-type-wx',
  'aprs-type-digi',
  'aprs-type-igate',
  'aprs-type-object',
  'aprs-type-other',
  'aprs-shape-own',
];

export function aprsMapMarkerShapeForType(type: AprsStationType | 'own'): AprsMapMarkerShape {
  if (type === 'own') {
    return 'aprs-shape-own';
  }

  return `aprs-type-${type}` as AprsMapMarkerShape;
}

export const APRS_MAP_TYPE_MARKER_SHAPES: readonly AprsMapMarkerShape[] = [
  'aprs-type-mobile',
  'aprs-type-fixed',
  'aprs-type-wx',
  'aprs-type-digi',
  'aprs-type-igate',
  'aprs-type-object',
  'aprs-type-other',
] as const;

/** Whether pixel (x,y) lies inside the filled type silhouette (matches chip icons). */
export function aprsMapMarkerShapeInside(shape: AprsMapMarkerShape, x: number, y: number, size: number): boolean {
  const center = (size - 1) / 2;
  const outer = size / 2 - 1;
  const dx = x - center;
  const dy = y - center;
  const r = outer;

  if (shape === 'aprs-type-mobile') {
    const top = center - r * 0.85;
    const bottom = center + r * 0.7;

    return y >= top && y <= bottom && Math.abs(dx) <= ((y - top) / (bottom - top)) * r * 0.95;
  }

  if (shape === 'aprs-type-fixed') {
    const roof = center - r * 0.35;
    const base = center + r * 0.75;

    return (
      y >= roof
      && y <= base
      && Math.abs(dx) <= (y < center ? ((y - roof) / (center - roof)) * r * 0.95 : r * 0.95)
    );
  }

  if (shape === 'aprs-type-wx') {
    return Math.hypot(dx, dy) <= r * 0.78;
  }

  if (shape === 'aprs-type-digi') {
    return Math.abs(dx) + Math.abs(dy) <= r;
  }

  if (shape === 'aprs-type-igate') {
    const half = r * 0.78;

    return Math.abs(dx) <= half && Math.abs(dy) <= half;
  }

  if (shape === 'aprs-type-object') {
    const pole = Math.abs(dx) <= r * 0.12 && dy >= -r * 0.85 && dy <= r * 0.9;
    const flag = dx >= -r * 0.05 && dx <= r * 0.88 && dy >= -r * 0.88 && dy <= -r * 0.15 && dy + dx * 0.45 >= -r * 0.55;

    return pole || flag;
  }

  if (shape === 'aprs-type-other') {
    const arms = 5;
    const angle = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
    const dist = Math.hypot(dx, dy);
    const wave = Math.cos(angle * arms);

    return dist <= r * (0.55 + 0.2 * wave);
  }

  return false;
}

/** Transparent border so the SDF halo is not clipped at the bitmap edge. */
export const APRS_MAP_MARKER_SDF_PADDING = 8;

/**
 * At `pixelRatio` 2 MapLibre draws `icon-halo-width` at half width on screen,
 * so these values give about 1.75 px (2 px selected) at 1x.
 */
export const APRS_MAP_MARKER_HALO_WIDTH = 3.5;
export const APRS_MAP_MARKER_SELECTED_HALO_WIDTH = 4;

/** SDF bitmap: MapLibre tints the silhouette with `icon-color` and draws `icon-halo-color` as the theme outline. */
export function aprsMapMarkerSdfImage(
  shape: AprsMapMarkerShape,
  size = 64,
): { width: number; height: number; data: Uint8ClampedArray } {
  const alpha = new Uint8ClampedArray(size * size * 4);
  const pad = Math.min(APRS_MAP_MARKER_SDF_PADDING, Math.floor(size / 4));
  const inner = size - pad * 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4;
      const on = aprsMapMarkerShapeInside(shape, x - pad, y - pad, inner);

      alpha[offset] = 255;
      alpha[offset + 1] = 255;
      alpha[offset + 2] = 255;
      alpha[offset + 3] = on ? 255 : 0;
    }
  }

  return { width: size, height: size, data: alphaMaskToSdf(alpha, size, size) };
}

/** @deprecated Use {@link aprsMapMarkerSdfImage}; kept for source-structure tests. */
export function aprsMapMarkerImage(shape: AprsMapMarkerShape, size = 24): { width: number; height: number; data: Uint8Array } {
  const sdf = aprsMapMarkerSdfImage(shape, size);

  return { width: sdf.width, height: sdf.height, data: new Uint8Array(sdf.data.buffer) };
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

/** One point per entry that has a plottable decoded position (stations and object/item entries). */
export function aprsMapFeatures(
  stations: readonly AprsStation[],
  selectedCall?: string,
  nowMs: number = Date.now(),
  labelResolver?: AprsMapLabelResolver,
): AprsMapFeatureCollection {
  const features: AprsMapFeature[] = [];
  const seen = new Set<string>();

  for (const station of stations) {
    const position = station.position?.value;

    if (seen.has(station.callsign) || !isPlottableAprsPosition(position) || !position) {
      continue;
    }

    seen.add(station.callsign);
    const defaultLabel = aprsEntryDisplayName(station);
    const resolved = labelResolver?.(station, defaultLabel);
    const operatorName = resolved?.operatorName.trim();
    const labelPill = operatorName ? (1 as const) : (0 as const);
    const label =
      labelPill === 1
        ? callsignMapLabelText(defaultLabel, operatorName, resolved?.operatorKind)
        : defaultLabel;

    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [position.longitude, position.latitude],
      },
      properties: {
        callsign: station.callsign,
        label,
        labelPill,
        lastHeardAt: station.position?.heardAt ?? station.lastHeardAt,
        selected: station.callsign === selectedCall ? 1 : 0,
        heard: aprsMapHeardProperty(aprsStationHeardStatus(station, nowMs)),
        markerIcon: aprsMapMarkerShapeForType(aprsStationType(station)),
        stationType: aprsStationType(station),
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
      labelPill: 0,
      lastHeardAt: '',
      selected: 0,
      heard: 'none',
      markerIcon: aprsMapMarkerShapeForType('own'),
      stationType: 'own',
      stale: 0,
    },
  };
}

export function aprsStationMarkerFillColorExpression(): NonNullable<SymbolLayerSpecification['paint']>['icon-color'] {
  return [
    'case',
    ['==', ['get', 'heard'], 'direct'],
    APRS_STATION_DIRECT_MARKER_COLOR,
    ['==', ['get', 'heard'], 'digi'],
    APRS_STATION_DIGI_MARKER_COLOR,
    APRS_STATION_SENT_MARKER_COLOR,
  ];
}

export function aprsStationMarkerSymbolLayout(): NonNullable<SymbolLayerSpecification['layout']> {
  return {
    'icon-image': ['get', 'markerIcon'],
    'icon-size': [
      'interpolate',
      ['linear'],
      ['zoom'],
      8,
      ['case', ['==', ['get', 'selected'], 1], 1, 0.8],
      14,
      ['case', ['==', ['get', 'selected'], 1], 1.15, 0.9],
    ],
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
  };
}

export function aprsStationMarkerSymbolPaint(
  outlineColor: string,
): NonNullable<SymbolLayerSpecification['paint']> {
  return {
    'icon-color': aprsStationMarkerFillColorExpression(),
    'icon-halo-color': outlineColor,
    'icon-halo-width': [
      'case',
      ['==', ['get', 'selected'], 1],
      APRS_MAP_MARKER_SELECTED_HALO_WIDTH,
      APRS_MAP_MARKER_HALO_WIDTH,
    ],
    'icon-halo-blur': 0,
    'icon-opacity': aprsStationStalePaintOpacity(),
  };
}

/** @deprecated Use {@link aprsStationMarkerSymbolLayout}. */
export function aprsMapMarkerShapeLayout(): NonNullable<SymbolLayerSpecification['layout']> {
  return aprsStationMarkerSymbolLayout();
}

/** @deprecated Use {@link aprsStationMarkerSymbolPaint}. */
export function aprsMapMarkerShapePaint(outlineColor = APRS_MAP_MARKER_OUTLINE_DARK): NonNullable<SymbolLayerSpecification['paint']> {
  return aprsStationMarkerSymbolPaint(outlineColor);
}

/** Register SDF type silhouettes after a MapLibre style reload. */
export function ensureAprsMapMarkerImages(instance: MapLibreMap): void {
  for (const shape of APRS_MAP_TYPE_MARKER_SHAPES) {
    if (!instance.hasImage(shape)) {
      instance.addImage(shape, aprsMapMarkerSdfImage(shape, 64), { pixelRatio: 2, sdf: true });
    }
  }

  if (!instance.hasImage(APRS_MAP_LABEL_PILL_IMAGE_ID)) {
    const pill = aprsMapLabelPillImage();
    const { stretchX, stretchY, content, ...image } = pill;

    instance.addImage(APRS_MAP_LABEL_PILL_IMAGE_ID, image, {
      pixelRatio: 2,
      stretchX,
      stretchY,
      content,
    });
  }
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
  /** All stations in the map view before filters (for “Showing N of M”). */
  totalEntries?: number;
}

/** Station count under the APRS tab map (heard stations plus optional own-beacon pin). */
export function aprsMapCaption(input: AprsMapCaptionInput): string {
  const total = input.totalEntries ?? input.plottedCount;
  const shown = input.heardPlottedCount + (input.hasOwnBeacon ? 1 : 0);
  let text = `Showing ${shown} of ${total} on the map`;

  if (input.unlocatedCount > 0) {
    text += ` · ${input.unlocatedCount} without a position`;
  }

  return text;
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

  return undefined;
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
  operatorLine?: string,
): MapPopupLine[] {
  const lines: MapPopupLine[] = [{ text: aprsEntryDisplayName(station) }];
  const objectBy = station.object ? `${station.object.kind === 'item' ? 'Item' : 'Object'} by ${station.object.sender}` : undefined;

  if (objectBy) {
    lines.push({ text: objectBy });
  }

  if (operatorLine) {
    lines.push({ text: operatorLine });
  }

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
