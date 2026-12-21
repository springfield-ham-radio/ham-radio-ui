export type MapPageSelectionKind =
  | 'repeater'
  | 'channel'
  | 'contact'
  | 'station'
  | 'aprs'
  | 'trip-line'
  | 'trip-stop';

export interface MapPageSelection {
  kind: MapPageSelectionKind;
  id: string;
  coordinate: [number, number];
  label: string;
}