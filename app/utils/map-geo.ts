import type { GeoPoint } from '@springfield/ham-radio-api';
import { compassPointBetween } from '~/utils/location-format';
import { haversineDistanceKm, latLonToMaidenhead } from '~/utils/maidenhead';
import { formatTripDistance, type DistanceUnit } from '~/utils/trip-channels';

function formatSignedDegrees(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(4)}° ${value >= 0 ? positive : negative}`;
}

/** Cursor readout such as `30.2672° N, 97.7431° W · EM10dg`. */
export function formatMapCursorReadout(latitude: number, longitude: number): string {
  const locator = latLonToMaidenhead(latitude, longitude, 6);
  const grid = locator ? `${locator.slice(0, 4)}${locator.slice(4).toLowerCase()}` : '—';

  return `${formatSignedDegrees(latitude, 'N', 'S')}, ${formatSignedDegrees(longitude, 'E', 'W')} · ${grid}`;
}

export function formatFromHome(from: GeoPoint | undefined, to: GeoPoint, unit: DistanceUnit): string | undefined {
  if (!from) {
    return undefined;
  }

  return `${formatTripDistance(haversineDistanceKm(from, to), unit)} · ${compassPointBetween(from, to)}`;
}
