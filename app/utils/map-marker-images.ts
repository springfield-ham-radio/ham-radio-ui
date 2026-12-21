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

const SDF_RADIUS = 8;
const SDF_CUTOFF = 0.25;

function drawDiamond(ctx: CanvasRenderingContext2D, size: number): void {
  const half = size * 0.24;
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.roundRect(-half, -half, half * 2, half * 2, size * 0.06);
  ctx.fill();
}

function drawRing(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
  ctx.lineWidth = size * 0.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.11, 0, Math.PI * 2);
  ctx.fill();
}

function drawClusterSquare(ctx: CanvasRenderingContext2D, size: number): void {
  const half = size * 0.34;
  ctx.beginPath();
  ctx.roundRect(-half, -half, half * 2, half * 2, size * 0.1);
  ctx.fill();
}

function drawTriangle(ctx: CanvasRenderingContext2D, size: number): void {
  const reach = size * 0.32;
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.06;
  ctx.beginPath();
  ctx.moveTo(0, -reach);
  ctx.lineTo(reach, reach * 0.78);
  ctx.lineTo(-reach, reach * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawTripStop(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * MapLibre tints `sdf` images and draws `icon-halo-*` from a signed distance
 * field in the alpha channel (edge at 0.75), so a plain antialiased bitmap
 * renders without a usable halo.
 */
export function alphaMaskToSdf(alpha: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const output = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = (alpha[(y * width + x) * 4 + 3] ?? 0) >= 128;
      let nearest = SDF_RADIUS;

      for (let dy = -SDF_RADIUS; dy <= SDF_RADIUS; dy += 1) {
        const sy = y + dy;

        for (let dx = -SDF_RADIUS; dx <= SDF_RADIUS; dx += 1) {
          const sx = x + dx;
          const other = sx < 0 || sy < 0 || sx >= width || sy >= height
            ? false
            : (alpha[(sy * width + sx) * 4 + 3] ?? 0) >= 128;

          if (other !== inside) {
            nearest = Math.min(nearest, Math.hypot(dx, dy) - 0.5);
          }
        }
      }

      const signed = inside ? -nearest : nearest;
      const offset = (y * width + x) * 4;
      output[offset] = 255;
      output[offset + 1] = 255;
      output[offset + 2] = 255;
      output[offset + 3] = Math.round(255 * (1 - SDF_CUTOFF - signed / SDF_RADIUS));
    }
  }

  return output;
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

function renderSdfImageData(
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
  context.translate(pixelSize / 2, pixelSize / 2);
  context.fillStyle = '#ffffff';
  context.strokeStyle = '#ffffff';
  draw(context, pixelSize);

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  image.data.set(alphaMaskToSdf(image.data, canvas.width, canvas.height));

  return image;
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

function renderMapMarkerImageData(imageId: string): ImageData | undefined {
  switch (imageId) {
    case MAP_MARKER_IMAGE_IDS.repeaterDiamond:
      return renderSdfImageData(MARKER_PIXEL_SIZE, drawDiamond);
    case MAP_MARKER_IMAGE_IDS.channelRing:
      return renderSdfImageData(MARKER_PIXEL_SIZE, drawRing);
    case MAP_MARKER_IMAGE_IDS.clusterSquare:
      return renderSdfImageData(MARKER_PIXEL_SIZE, drawClusterSquare);
    case MAP_MARKER_IMAGE_IDS.aprsTriangle:
      return renderSdfImageData(MARKER_PIXEL_SIZE, drawTriangle);
    case MAP_MARKER_IMAGE_IDS.tripStop:
      return renderSdfImageData(MARKER_PIXEL_SIZE, drawTripStop);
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

const ALL_MAP_MARKER_IMAGE_IDS = Object.values(MAP_MARKER_IMAGE_IDS);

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

export const MAP_SDF_ICON_HALO_PAINT = {
  'icon-halo-color': '#ffffff',
  'icon-halo-width': 1.5,
  'icon-halo-blur': 0.25,
} as const;

export const MAP_CLUSTER_ICON_PAINT = {
  'icon-color': '#334155',
  ...MAP_SDF_ICON_HALO_PAINT,
} as const;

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
