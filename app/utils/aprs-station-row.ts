import type { GeoPoint } from '@springfield/ham-radio-api';
import { formatFromHome } from '~/utils/map-geo';
import type { AprsStation } from '~/utils/aprs-stations';
import type { DistanceUnit } from '~/utils/trip-channels';

export function aprsStationTypeLabel(station: AprsStation): string {
  if (station.weather) {
    return 'WX';
  }

  if (station.reportedName) {
    return 'Object';
  }

  if (station.message) {
    return 'Message';
  }

  if (station.statusText) {
    return 'Status';
  }

  return 'Station';
}

export function aprsStationDistanceBearing(
  station: AprsStation,
  home: GeoPoint | undefined,
  unit: DistanceUnit,
): string | undefined {
  const position = station.position?.value;

  if (!position || !home) {
    return undefined;
  }

  return formatFromHome(home, { latitude: position.latitude, longitude: position.longitude }, unit);
}
