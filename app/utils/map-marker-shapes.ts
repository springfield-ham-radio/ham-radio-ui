import type { MapPageLayerControlKey } from '~/utils/map-page-settings';

export type MapMarkerShape =
  | 'repeater-diamond'
  | 'channel-ring'
  | 'contact-square'
  | 'cluster-square'
  | 'station-home-pin'
  | 'station-other-pin'
  | 'aprs-triangle'
  | 'trip-stop';

export const MAP_SHAPE_BY_LAYER: Record<MapPageLayerControlKey, MapMarkerShape> = {
  repeaters: 'repeater-diamond',
  channels: 'channel-ring',
  log: 'contact-square',
  aprs: 'aprs-triangle',
  stations: 'station-home-pin',
  trips: 'trip-stop',
};

export function mapLayerShape(key: MapPageLayerControlKey): MapMarkerShape {
  return MAP_SHAPE_BY_LAYER[key];
}