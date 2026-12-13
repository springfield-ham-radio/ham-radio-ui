import {
  defaultAntennaWhatIf,
  resolveAntennaView,
  resolveStationLocation,
  selectedRadioStation,
  type RadioStation,
  type StationAntennaStore,
  type StationDraft,
} from '~/utils/antenna-station';
import { aprsBeaconSettingsError, type SavedRadioAprsBeacon } from '~/utils/aprs-beacon';
import { formatLatitude, formatLongitude, locatedPoint, pointToMaidenhead } from '~/utils/location-format';
import { isValidLatitude, isValidLongitude } from '~/utils/maidenhead';

export interface AprsBeaconLocationPrefill {
  latitude: number;
  longitude: number;
  /** Station nickname, for example `Home`. */
  label: string;
}

export interface AprsBeaconStationPoint {
  latitude: number;
  longitude: number;
  nickname: string;
  gridsquare?: string;
}

function coordinatesFromStation(station: RadioStation): { latitude: number; longitude: number } | undefined {
  const draft: StationDraft = {
    nickname: station.nickname,
    gridsquare: station.gridsquare,
    latitude: station.latitude,
    longitude: station.longitude,
    locationSource: station.locationSource,
  };
  const resolved = resolveStationLocation(draft);

  return locatedPoint(resolved.latitude, resolved.longitude);
}

/**
 * Default beacon coordinates from the operator’s station library.
 *
 * Uses an explicit `stationId` when present (future `SavedRadio.stationId`), otherwise
 * the selected station antenna via `resolveAntennaView` with source `station` only.
 */
export function resolveAprsBeaconLocation(
  store: StationAntennaStore,
  options?: { stationId?: string },
): AprsBeaconLocationPrefill | undefined {
  if (options?.stationId) {
    const station = store.stations.find((entry) => entry.id === options.stationId);

    if (!station) {
      return undefined;
    }

    const point = coordinatesFromStation(station);

    if (!point) {
      return undefined;
    }

    return {
      latitude: point.latitude,
      longitude: point.longitude,
      label: station.nickname,
    };
  }

  const view = resolveAntennaView(store, 'station', defaultAntennaWhatIf());

  if (view) {
    const station = view.stationId
      ? store.stations.find((entry) => entry.id === view.stationId)
      : selectedRadioStation(store);
    const point = locatedPoint(view.latitude, view.longitude) ?? (station ? coordinatesFromStation(station) : undefined);

    if (point) {
      return {
        latitude: point.latitude,
        longitude: point.longitude,
        label: view.stationNickname ?? station?.nickname ?? 'Station',
      };
    }
  }

  const selected = selectedRadioStation(store);
  const point = selected ? coordinatesFromStation(selected) : undefined;

  if (selected && point) {
    return {
      latitude: point.latitude,
      longitude: point.longitude,
      label: selected.nickname,
    };
  }

  return undefined;
}

/**
 * Live station coordinates for a linked radio, or the same fallback as {@link resolveAprsBeaconLocation}.
 */
export function resolveAprsBeaconStationPoint(
  store: StationAntennaStore,
  stationId?: string,
): AprsBeaconStationPoint | undefined {
  if (stationId) {
    const station = store.stations.find((entry) => entry.id === stationId);

    if (!station) {
      return undefined;
    }

    const point = coordinatesFromStation(station);

    if (!point) {
      return undefined;
    }

    const gridsquare = pointToMaidenhead(point, 6);

    return {
      latitude: point.latitude,
      longitude: point.longitude,
      nickname: station.nickname,
      ...(gridsquare ? { gridsquare } : {}),
    };
  }

  const prefill = resolveAprsBeaconLocation(store);

  if (!prefill) {
    return undefined;
  }

  const gridsquare = pointToMaidenhead({ latitude: prefill.latitude, longitude: prefill.longitude }, 6);

  return {
    latitude: prefill.latitude,
    longitude: prefill.longitude,
    nickname: prefill.label,
    ...(gridsquare ? { gridsquare } : {}),
  };
}

export function formatAprsBeaconStationLocationLabel(point: AprsBeaconStationPoint): string {
  return `${point.nickname}: ${formatLatitude(point.latitude)} ${formatLongitude(point.longitude)}${point.gridsquare ? ` · ${point.gridsquare}` : ''}`;
}

/**
 * Coordinates used on the air: custom settings as saved; station mode uses the live station point.
 */
export function resolveBeaconForSend(
  settings: SavedRadioAprsBeacon,
  stationPoint: Pick<AprsBeaconStationPoint, 'latitude' | 'longitude'> | undefined,
): SavedRadioAprsBeacon | undefined {
  const source = settings.locationSource ?? 'custom';

  if (source === 'custom') {
    return aprsBeaconSettingsError(settings) ? undefined : settings;
  }

  if (!stationPoint) {
    return undefined;
  }

  const merged: SavedRadioAprsBeacon = {
    ...settings,
    latitude: stationPoint.latitude,
    longitude: stationPoint.longitude,
  };

  return aprsBeaconSettingsError(merged) ? undefined : merged;
}

export function formatAprsBeaconSummaryPosition(latitude: number, longitude: number): string {
  if (!isValidLatitude(latitude) || !isValidLongitude(longitude)) {
    return 'No position';
  }

  return `${formatLatitude(latitude)} ${formatLongitude(longitude)}`;
}
