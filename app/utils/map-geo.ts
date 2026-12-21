import type { GeoPoint } from '@springfield/ham-radio-api';
import { formatTripDistance, type DistanceUnit } from '~/utils/trip-channels';
import { haversineDistanceKm, latLonToMaidenhead } from '~/utils/maidenhead';

const COMPASS_POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] as const;

export function initialBearingDeg(from: GeoPoint, to: GeoPoint): number {
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;
  const deltaLon = ((to.longitude - from.longitude) * Math.PI) / 180;
  const y = Math.sin(deltaLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon);
  const bearing = (Math.atan2(y, x) * 180) / Math.PI;

  return (bearing + 360) % 360;
}

export function compassPoint(degrees: number): (typeof COMPASS_POINTS)[number] {
  const index = Math.round(degrees / 22.5) % 16;

  return COMPASS_POINTS[index] ?? 'N';
}

export function formatLatitudeDmsSigned(latitude: number): string {
  const absolute = Math.abs(latitude);
  const direction = latitude >= 0 ? 'N' : 'S';

  return `${absolute.toFixed(4)}° ${direction}`;
}

export function formatLongitudeDmsSigned(longitude: number): string {
  const absolute = Math.abs(longitude);
  const direction = longitude >= 0 ? 'E' : 'W';

  return `${absolute.toFixed(4)}° ${direction}`;
}

export function formatMapCursorReadout(latitude: number, longitude: number): string {
  const grid = latLonToMaidenhead(latitude, longitude, 6) ?? '—';

  return `${formatLatitudeDmsSigned(latitude)}, ${formatLongitudeDmsSigned(longitude)} · ${grid}`;
}

export function formatFromHome(from: GeoPoint | undefined, to: GeoPoint, unit: DistanceUnit): string | undefined {
  if (!from) {
    return undefined;
  }

  const distanceKm = haversineDistanceKm(from, to);
  const bearing = initialBearingDeg(from, to);

  return `${formatTripDistance(distanceKm, unit)} · ${compassPoint(bearing)}`;
}