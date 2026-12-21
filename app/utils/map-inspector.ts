import type { RadioChannel } from '@springfield/ham-radio-api';
import type { GeoPoint } from '@springfield/ham-radio-api';
import type { AprsStation } from '~/utils/aprs-stations';
import { antennaTypeById } from '~/utils/antenna-types';
import { formatStationLocation, type RadioStation } from '~/utils/antenna-station';
import { formatFrequencyMHz } from '~/utils/channel-edit';
import type { ChannelMapFeatureProperties } from '~/utils/channel-map';
import { formatMapCursorReadout, formatFromHome } from '~/utils/map-geo';
import type { MapMarkerShape } from '~/utils/map-marker-shapes';
import { mapLayerShape } from '~/utils/map-marker-shapes';
import { mapAprsPopupLines, mapStationAntennas } from '~/utils/map-page-layers';
import type { SavedChannel } from '~/utils/saved-channels-db';
import { qslStatusLabel, type StationLogMapPoint } from '~/utils/station-log-map';
import type { TimeDisplaySettings } from '~/utils/time-display';
import type { DistanceUnit } from '~/utils/trip-channels';
import { HOME_STATION_ID, type StationAntenna } from '~/utils/antenna-station';

export type MapInspectorActionId =
  | 'add-to-radio'
  | 'copy'
  | 'open-channels'
  | 'open-log'
  | 'edit-station'
  | 'close';

export interface MapInspectorAction {
  id: MapInspectorActionId;
  label: string;
  icon?: string;
  primary?: boolean;
}

export interface MapInspectorRow {
  label: string;
  value: string;
}

export interface MapInspectorModel {
  shape: MapMarkerShape;
  kicker: string;
  title: string;
  subtitle?: string;
  rows: MapInspectorRow[];
  actions: MapInspectorAction[];
  copyText: string;
}

export interface MapInspectorContext {
  homePoint?: GeoPoint;
  distanceUnit: DistanceUnit;
  timeDisplay: TimeDisplaySettings;
  aprsNowMs: number;
  antennas: readonly StationAntenna[];
}

function channelKicker(channel: SavedChannel, band?: string): string {
  const shapeLabel = channel.kind === 'repeater' ? 'Repeater' : 'Channel';
  const bandLabel = band?.trim();

  return bandLabel ? `◆ ${shapeLabel} · ${bandLabel}` : `◆ ${shapeLabel}`;
}

function geoRows(
  ctx: MapInspectorContext,
  latitude: number,
  longitude: number,
  locationLabel?: string,
): MapInspectorRow[] {
  const rows: MapInspectorRow[] = [];

  if (locationLabel) {
    rows.push({ label: 'Location', value: locationLabel });
  }

  rows.push({
    label: 'Coordinates',
    value: formatMapCursorReadout(latitude, longitude),
  });

  const fromHome = formatFromHome(ctx.homePoint, { latitude, longitude }, ctx.distanceUnit);

  if (fromHome) {
    rows.push({ label: 'From Home', value: fromHome });
  }

  return rows;
}

export function mapInspectorForChannel(
  channel: SavedChannel,
  properties: ChannelMapFeatureProperties | undefined,
  ctx: MapInspectorContext,
  latitude: number,
  longitude: number,
): MapInspectorModel {
  const title = channel.callsign?.trim() || channel.name?.trim() || 'Channel';
  const subtitle = channel.callsign && channel.name ? channel.name : undefined;
  const band = properties?.band;
  const rx = properties?.receiveLabel ?? formatFrequencyMHz(channel.receiveFrequency);
  const tx = properties?.transmitLabel ?? formatFrequencyMHz(channel.transmitFrequency);
  const toneParts = [properties?.transmitToneLabel, properties?.receiveToneLabel].filter((part) => part?.trim());

  const rows: MapInspectorRow[] = [
    { label: 'RX / TX', value: `${rx} / ${tx}` },
  ];

  if (toneParts.length > 0) {
    rows.push({ label: 'Tone', value: toneParts.join(' · ') });
  }

  rows.push(...geoRows(ctx, latitude, longitude, properties?.locationLabel));

  const copyText = [title, `RX ${rx} · TX ${tx}`, toneParts.join(' · '), properties?.locationLabel]
    .filter((part) => part && part.length > 0)
    .join(' · ');

  const actions: MapInspectorAction[] = [
    { id: 'add-to-radio', label: 'Add to radio', icon: 'i-lucide-radio', primary: true },
    { id: 'copy', label: 'Copy', icon: 'i-lucide-copy' },
    { id: 'open-channels', label: 'Open in Channels', icon: 'i-lucide-list' },
  ];

  return {
    shape: channel.kind === 'repeater' ? 'repeater-diamond' : 'channel-ring',
    kicker: channelKicker(channel, band),
    title,
    subtitle,
    rows,
    actions,
    copyText,
  };
}

export function mapInspectorForContact(
  point: StationLogMapPoint,
  precisionLabel: string,
  ctx: MapInspectorContext,
): MapInspectorModel {
  const sorted = [...point.qsos].sort((left, right) => left.theirCallsign.localeCompare(right.theirCallsign));
  const primary = sorted[0];
  const title = sorted.length === 1 ? primary.theirCallsign : `${primary.theirCallsign} +${sorted.length - 1}`;
  const subtitle = precisionLabel || qslStatusLabel(point.status);

  const rows: MapInspectorRow[] = [
    { label: 'QSL', value: qslStatusLabel(point.status) },
    ...geoRows(ctx, point.latitude, point.longitude, point.grid || undefined),
  ];

  const actions: MapInspectorAction[] = sorted.length === 1
    ? [
        { id: 'open-log', label: 'Open in Log', icon: 'i-lucide-book-open', primary: true },
        { id: 'copy', label: 'Copy', icon: 'i-lucide-copy' },
      ]
    : [{ id: 'copy', label: 'Copy', icon: 'i-lucide-copy' }];

  const copyText = sorted.map((qso) => qso.theirCallsign).join(', ');

  return {
    shape: 'contact-square',
    kicker: '◆ Contact',
    title,
    subtitle,
    rows,
    actions,
    copyText,
  };
}

export function mapInspectorForStation(
  station: RadioStation,
  ctx: MapInspectorContext,
  latitude: number,
  longitude: number,
): MapInspectorModel {
  const antennas = mapStationAntennas(station.id, ctx.antennas);
  const antennaSummary = antennas.length === 0
    ? 'No antennas'
    : antennas
        .slice(0, 3)
        .map((antenna) => {
          const type = antennaTypeById(antenna.typeId);
          return antenna.nickname.trim() || type?.label || 'Antenna';
        })
        .join(', ');

  const rows: MapInspectorRow[] = [
    { label: 'Place', value: formatStationLocation(station) },
    { label: 'Antennas', value: antennaSummary },
    ...geoRows(ctx, latitude, longitude),
  ];

  return {
    shape: station.id === HOME_STATION_ID ? 'station-home-pin' : 'station-other-pin',
    kicker: station.id === HOME_STATION_ID ? '◆ Station · Home' : '◆ Station',
    title: station.nickname,
    subtitle: formatStationLocation(station),
    rows,
    actions: [
      { id: 'edit-station', label: 'Edit station', icon: 'i-lucide-pencil', primary: true },
      { id: 'copy', label: 'Copy', icon: 'i-lucide-copy' },
    ],
    copyText: `${station.nickname} · ${formatStationLocation(station)}`,
  };
}

export function mapInspectorForAprs(
  station: AprsStation,
  ctx: MapInspectorContext,
): MapInspectorModel {
  const lines = mapAprsPopupLines(
    {
      callsign: station.callsign,
      lastHeardAt: station.lastHeardAt,
      comment: station.comment?.value,
    },
    ctx.timeDisplay,
    station,
    ctx.aprsNowMs,
  );

  const rows = lines.slice(1).map((line, index) => ({
    label: index === 0 ? 'Heard' : 'Details',
    value: line.text,
  }));

  return {
    shape: 'aprs-triangle',
    kicker: '◆ APRS',
    title: station.callsign,
    subtitle: station.comment?.value,
    rows: [
      ...rows,
      ...geoRows(ctx, station.latitude, station.longitude),
    ],
    actions: [{ id: 'copy', label: 'Copy', icon: 'i-lucide-copy' }],
    copyText: `${station.callsign}${station.comment?.value ? ` · ${station.comment.value}` : ''}`,
  };
}

export function mapInspectorForTripLine(groupName: string): MapInspectorModel {
  return {
    shape: 'trip-stop',
    kicker: '◆ Trip',
    title: groupName,
    subtitle: 'Straight-line route',
    rows: [],
    actions: [{ id: 'copy', label: 'Copy', icon: 'i-lucide-copy' }],
    copyText: groupName,
  };
}

export function mapInspectorForTripStop(
  label: string,
  city: string | undefined,
  channel: SavedChannel | undefined,
  ctx: MapInspectorContext,
  latitude: number,
  longitude: number,
): MapInspectorModel {
  const rows = geoRows(ctx, latitude, longitude, city);

  const actions: MapInspectorAction[] = channel
    ? [
        { id: 'open-channels', label: 'Open in Channels', icon: 'i-lucide-list', primary: true },
        { id: 'copy', label: 'Copy', icon: 'i-lucide-copy' },
      ]
    : [{ id: 'copy', label: 'Copy', icon: 'i-lucide-copy' }];

  return {
    shape: 'trip-stop',
    kicker: '◆ Trip stop',
    title: label,
    subtitle: city,
    rows,
    actions,
    copyText: city ? `${label} · ${city}` : label,
  };
}

export function mapLayerShapeForLayerKey(layer: Parameters<typeof mapLayerShape>[0]): MapMarkerShape {
  return mapLayerShape(layer);
}

export function mapInspectorChannelAsRadio(channel: SavedChannel): RadioChannel {
  return channel as unknown as RadioChannel;
}