import type { Map as MapLibreMap } from 'maplibre-gl';
import { APRS_STATION_DIGI_MARKER_COLOR, APRS_STATION_DIRECT_MARKER_COLOR } from '~/utils/aprs-heard';
import { APRS_STATION_SENT_MARKER_COLOR } from '~/utils/aprs-map';
import { MAP_STATION_OTHER_PIN_COLOR } from '~/utils/map-page-layers';
import { QSL_MARKER_COLOR, STATION_PIN_COLOR } from '~/utils/station-log-map';

export const MAP_MARKER_IMAGE_IDS = {
  repeaterDiamond: 'map-marker-repeater-diamond',
  channelRing: 'map-marker-channel-ring',
  clusterSquare: 'map-marker-cluster-square',
  contactNone: 'map-marker-contact-none',
  contactSent: 'map-marker-contact-sent',
  contactReceived: 'map-marker-contact-received',
  contactBoth: 'map-marker-contact-both',
  contactMixed: 'map-marker-contact-mixed',
  stationHomePin: 'map-marker-station-home',
  stationOtherPin: 'map-marker-station-other',
  aprsTriangle: 'map-marker-aprs-triangle',
  tripStop: 'map-marker-trip-stop',
} as const;

export type MapMarkerTintableImageId =
  | typeof MAP_MARKER_IMAGE_IDS.repeaterDiamond
  | typeof MAP_MARKER_IMAGE_IDS.channelRing
  | typeof MAP_MARKER_IMAGE_IDS.clusterSquare
  | typeof MAP_MARKER_IMAGE_IDS.aprsTriangle
  | typeof MAP_MARKER_IMAGE_IDS.tripStop;

export function contactMarkerImageId(status: string): string {
  switch (status) {
    case 'sent':
      return MAP_MARKER_IMAGE_IDS.contactSent;
    case 'received':
      return MAP_MARKER_IMAGE_IDS.contactReceived;
    case 'both':
      return MAP_MARKER_IMAGE_IDS.contactBoth;
    case 'mixed':
      return MAP_MARKER_IMAGE_IDS.contactMixed;
    default:
      return MAP_MARKER_IMAGE_IDS.contactNone;
  }
}

export function contactMarkerImageExpression(): ['match', ...unknown[]] {
  return [
    'match',
    ['get', 'status'],
    'sent',
    MAP_MARKER_IMAGE_IDS.contactSent,
    'received',
    MAP_MARKER_IMAGE_IDS.contactReceived,
    'both',
    MAP_MARKER_IMAGE_IDS.contactBoth,
    'mixed',
    MAP_MARKER_IMAGE_IDS.contactMixed,
    MAP_MARKER_IMAGE_IDS.contactNone,
  ];
}

function drawTintableShape(
  context: CanvasRenderingContext2D,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): void {
  const center = size / 2;
  context.clearRect(0, 0, size, size);
  context.save();
  context.translate(center, center);
  draw(context, size);
  context.restore();
}

function drawDiamond(ctx: CanvasRenderingContext2D, size: number): void {
  const half = size * 0.34;
  ctx.beginPath();
  ctx.moveTo(0, -half);
  ctx.lineTo(half, 0);
  ctx.lineTo(0, half);
  ctx.lineTo(-half, 0);
  ctx.closePath();
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1, size * 0.07);
  ctx.stroke();
}

function drawRing(ctx: CanvasRenderingContext2D, size: number): void {
  const outer = size * 0.34;
  const inner = size * 0.14;
  ctx.beginPath();
  ctx.arc(0, 0, outer, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, size * 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, inner, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1, size * 0.06);
  ctx.stroke();
}

function drawClusterSquare(ctx: CanvasRenderingContext2D, size: number): void {
  const half = size * 0.32;
  const radius = size * 0.08;
  ctx.beginPath();
  ctx.roundRect(-half, -half, half * 2, half * 2, radius);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1, size * 0.07);
  ctx.stroke();
}

function drawTriangle(ctx: CanvasRenderingContext2D, size: number): void {
  const top = size * 0.34;
  ctx.beginPath();
  ctx.moveTo(0, -top);
  ctx.lineTo(top * 0.95, top * 0.75);
  ctx.lineTo(-top * 0.95, top * 0.75);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1, size * 0.07);
  ctx.stroke();
}

function drawTripStop(ctx: CanvasRenderingContext2D, size: number): void {
  const radius = size * 0.32;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1, size * 0.07);
  ctx.stroke();
}

function drawContactSquare(
  context: CanvasRenderingContext2D,
  size: number,
  fillColor: string,
  glyph: 'dot' | 'check' | 'arrow',
): void {
  const center = size / 2;
  const half = size * 0.3;
  const radius = size * 0.08;

  context.clearRect(0, 0, size, size);
  context.beginPath();
  context.roundRect(center - half, center - half, half * 2, half * 2, radius);
  context.fillStyle = fillColor;
  context.fill();
  context.strokeStyle = '#ffffff';
  context.lineWidth = Math.max(1, size * 0.06);
  context.stroke();

  context.fillStyle = '#ffffff';
  context.strokeStyle = '#0f172a';
  context.lineWidth = Math.max(1, size * 0.08);
  context.lineCap = 'round';
  context.lineJoin = 'round';

  if (glyph === 'dot') {
    context.beginPath();
    context.arc(center, center, size * 0.06, 0, Math.PI * 2);
    context.fill();
    return;
  }

  if (glyph === 'check') {
    context.beginPath();
    context.moveTo(center - size * 0.11, center);
    context.lineTo(center - size * 0.02, center + size * 0.1);
    context.lineTo(center + size * 0.14, center - size * 0.1);
    context.stroke();
    return;
  }

  context.beginPath();
  context.moveTo(center - size * 0.1, center + size * 0.08);
  context.lineTo(center + size * 0.08, center - size * 0.1);
  context.moveTo(center + size * 0.08, center - size * 0.1);
  context.lineTo(center - size * 0.02, center - size * 0.1);
  context.stroke();
}

function drawStationPin(
  context: CanvasRenderingContext2D,
  size: number,
  fillColor: string,
  glyph: 'home' | 'antenna',
): void {
  const width = size;
  const height = Math.round(size * 1.33);
  context.clearRect(0, 0, width, height);
  const pinX = width / 2;
  const pinTop = height * 0.34;

  context.beginPath();
  context.moveTo(pinX, height - 2);
  context.bezierCurveTo(pinX, height - 2, 2, height * 0.58, 2, height * 0.35);
  context.arc(pinX, height * 0.35, width * 0.38, Math.PI, 0);
  context.bezierCurveTo(width - 2, height * 0.58, pinX, height - 2, pinX, height - 2);
  context.closePath();
  context.fillStyle = fillColor;
  context.fill();
  context.strokeStyle = '#ffffff';
  context.lineWidth = Math.max(1, width * 0.08);
  context.stroke();

  context.fillStyle = '#ffffff';
  context.strokeStyle = '#0f172a';
  context.lineWidth = Math.max(1, width * 0.07);
  context.lineCap = 'round';

  if (glyph === 'home') {
    const scale = width * 0.1;
    const baseY = pinTop + scale * 2;
    context.beginPath();
    context.moveTo(pinX, pinTop);
    context.lineTo(pinX + scale * 1.6, baseY - scale);
    context.lineTo(pinX - scale * 1.6, baseY - scale);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillRect(pinX - scale * 1.1, baseY - scale, scale * 2.2, scale * 1.6);
    return;
  }

  const poleTop = pinTop + height * 0.02;
  const poleBottom = pinTop + height * 0.18;
  context.beginPath();
  context.moveTo(pinX, poleBottom);
  context.lineTo(pinX, poleTop);
  context.stroke();
  context.beginPath();
  context.moveTo(pinX - width * 0.14, poleTop + height * 0.04);
  context.lineTo(pinX + width * 0.14, poleTop + height * 0.04);
  context.stroke();
}

function renderToImageData(
  pixelSize: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): ImageData | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = pixelSize * dpr;
  canvas.height = pixelSize * dpr;
  const context = canvas.getContext('2d');

  if (!context) {
    return undefined;
  }

  context.scale(dpr, dpr);
  drawTintableShape(context, pixelSize, draw);

  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function renderStationPinImage(
  fillColor: string,
  glyph: 'home' | 'antenna',
): ImageData | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }

  const displayWidth = 24;
  const displayHeight = 32;
  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = displayWidth * dpr;
  canvas.height = displayHeight * dpr;
  const context = canvas.getContext('2d');

  if (!context) {
    return undefined;
  }

  context.scale(dpr, dpr);
  drawStationPin(context, displayWidth, fillColor, glyph);

  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function renderContactImage(
  fillColor: string,
  glyph: 'dot' | 'check' | 'arrow',
): ImageData | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }

  const size = 28;
  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const context = canvas.getContext('2d');

  if (!context) {
    return undefined;
  }

  context.scale(dpr, dpr);
  drawContactSquare(context, size, fillColor, glyph);

  return context.getImageData(0, 0, canvas.width, canvas.height);
}

const MARKER_PIXEL_SIZE = 28;

export function renderMapMarkerImageData(imageId: string): ImageData | undefined {
  switch (imageId) {
    case MAP_MARKER_IMAGE_IDS.repeaterDiamond:
      return renderToImageData(MARKER_PIXEL_SIZE, drawDiamond);
    case MAP_MARKER_IMAGE_IDS.channelRing:
      return renderToImageData(MARKER_PIXEL_SIZE, drawRing);
    case MAP_MARKER_IMAGE_IDS.clusterSquare:
      return renderToImageData(MARKER_PIXEL_SIZE, drawClusterSquare);
    case MAP_MARKER_IMAGE_IDS.aprsTriangle:
      return renderToImageData(MARKER_PIXEL_SIZE, drawTriangle);
    case MAP_MARKER_IMAGE_IDS.tripStop:
      return renderToImageData(MARKER_PIXEL_SIZE, drawTripStop);
    case MAP_MARKER_IMAGE_IDS.contactNone:
      return renderContactImage(QSL_MARKER_COLOR.none, 'dot');
    case MAP_MARKER_IMAGE_IDS.contactSent:
      return renderContactImage(QSL_MARKER_COLOR.sent, 'arrow');
    case MAP_MARKER_IMAGE_IDS.contactReceived:
      return renderContactImage(QSL_MARKER_COLOR.received, 'check');
    case MAP_MARKER_IMAGE_IDS.contactBoth:
      return renderContactImage(QSL_MARKER_COLOR.both, 'check');
    case MAP_MARKER_IMAGE_IDS.contactMixed:
      return renderContactImage(QSL_MARKER_COLOR.mixed, 'dot');
    case MAP_MARKER_IMAGE_IDS.stationHomePin:
      return renderStationPinImage(STATION_PIN_COLOR, 'home');
    case MAP_MARKER_IMAGE_IDS.stationOtherPin:
      return renderStationPinImage(MAP_STATION_OTHER_PIN_COLOR, 'antenna');
    default:
      return undefined;
  }
}

export const ALL_MAP_MARKER_IMAGE_IDS = Object.values(MAP_MARKER_IMAGE_IDS);

const SDF_MAP_MARKER_IMAGE_IDS = new Set<string>([
  MAP_MARKER_IMAGE_IDS.repeaterDiamond,
  MAP_MARKER_IMAGE_IDS.channelRing,
  MAP_MARKER_IMAGE_IDS.clusterSquare,
  MAP_MARKER_IMAGE_IDS.aprsTriangle,
  MAP_MARKER_IMAGE_IDS.tripStop,
]);

export function ensureMapPageMarkerImages(instance: MapLibreMap): void {
  for (const imageId of ALL_MAP_MARKER_IMAGE_IDS) {
    if (instance.hasImage(imageId)) {
      continue;
    }

    const image = renderMapMarkerImageData(imageId);

    if (image) {
      instance.addImage(imageId, image, {
        pixelRatio: 2,
        sdf: SDF_MAP_MARKER_IMAGE_IDS.has(imageId),
      });
    }
  }
}

export function channelBandIconColorExpression(): ['get', 'bandColor'] {
  return ['get', 'bandColor'];
}

export function aprsMarkerColorExpression(): ['case', ...unknown[]] {
  return [
    'case',
    ['==', ['get', 'selected'], 1],
    '#c2410c',
    ['==', ['get', 'heard'], 'direct'],
    APRS_STATION_DIRECT_MARKER_COLOR,
    ['==', ['get', 'heard'], 'digi'],
    APRS_STATION_DIGI_MARKER_COLOR,
    APRS_STATION_SENT_MARKER_COLOR,
  ];
}