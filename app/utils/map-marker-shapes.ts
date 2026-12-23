import type { MapPageLayerControlKey } from '~/utils/map-page-settings';

import type { AprsStationType } from '~/utils/aprs-type-filter';

export type MapMarkerShape =
  | 'repeater-diamond'
  | 'channel-ring'
  | 'contact-square'
  | 'cluster-square'
  | 'station-home-pin'
  | 'station-other-pin'
  | 'aprs-triangle'
  | 'aprs-type-mobile'
  | 'aprs-type-fixed'
  | 'aprs-type-wx'
  | 'aprs-type-digi'
  | 'aprs-type-igate'
  | 'aprs-type-object'
  | 'aprs-type-other'
  | 'trip-stop';

const MAP_SHAPE_BY_LAYER: Record<MapPageLayerControlKey, MapMarkerShape> = {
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

const APRS_TYPE_SHAPE: Record<AprsStationType, MapMarkerShape> = {
  mobile: 'aprs-type-mobile',
  fixed: 'aprs-type-fixed',
  wx: 'aprs-type-wx',
  digi: 'aprs-type-digi',
  igate: 'aprs-type-igate',
  object: 'aprs-type-object',
  other: 'aprs-type-other',
};

export function mapAprsTypeShape(type: AprsStationType): MapMarkerShape {
  return APRS_TYPE_SHAPE[type];
}
