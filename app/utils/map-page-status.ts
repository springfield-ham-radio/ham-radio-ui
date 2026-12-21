import type { HeaderBadge } from '~/utils/header-ui';
import { formatCount } from '~/utils/format-count';
import type { MapPageLayerControlKey } from '~/utils/map-page-settings';

export const MAP_PAGE_HELP =
  'Plot repeaters, channels, contacts, stations, trips, and heard APRS on one map. Use Quick Search (/) to jump to a callsign or grid. Layer chips, legend, and controls sit on the map canvas.';

export function mapPlottedContactCount(
  features: readonly { properties?: { count?: number } }[],
): number {
  return features.reduce((sum, feature) => sum + (feature.properties?.count ?? 0), 0);
}

export function mapTotalPlottedCount(input: {
  repeaters: number;
  channels: number;
  contacts: number;
  stations: number;
  aprs: number;
  tripStops: number;
}): number {
  return input.repeaters + input.channels + input.contacts + input.stations + input.aprs + input.tripStops;
}

export function mapPlottedPillLabel(total: number): string {
  return `${formatCount(total, 'item')} plotted`;
}

export function mapNotPlottedItemCount(input: {
  repeaterUnlocated: number;
  channelUnlocated: number;
  contactUnmapped: number;
  stationHomeUnlocated: boolean;
  stationOtherUnlocated: number;
}): number {
  return (
    input.repeaterUnlocated +
    input.channelUnlocated +
    input.contactUnmapped +
    (input.stationHomeUnlocated ? 1 : 0) +
    input.stationOtherUnlocated
  );
}

export interface MapNotPlottedItem {
  key: string;
  label: string;
  count: number;
  linkLabel: string;
  to: string;
}

export function mapPageStatusLine(
  repeaterCount: number,
  channelCount: number,
  contactPlottedCount: number,
): string {
  return `${formatCount(repeaterCount, 'repeater')} · ${formatCount(channelCount, 'channel')} · ${formatCount(contactPlottedCount, 'contact')} plotted`;
}

export function mapNotPlottedItems(input: {
  repeaterUnlocated: number;
  channelUnlocated: number;
  contactUnmapped: number;
  stationHomeUnlocated: boolean;
  stationOtherUnlocated: number;
}): MapNotPlottedItem[] {
  const items: MapNotPlottedItem[] = [];

  if (input.stationHomeUnlocated || input.stationOtherUnlocated > 0) {
    const count = (input.stationHomeUnlocated ? 1 : 0) + input.stationOtherUnlocated;
    items.push({
      key: 'stations',
      label: count === 1 ? '1 station has no location' : `${count} stations have no location`,
      count,
      linkLabel: 'Open Preferences → Stations',
      to: '/preferences?section=stations',
    });
  }

  if (input.repeaterUnlocated > 0) {
    items.push({
      key: 'repeaters',
      label: input.repeaterUnlocated === 1 ? '1 repeater is not plotted' : `${input.repeaterUnlocated} repeaters are not plotted`,
      count: input.repeaterUnlocated,
      linkLabel: 'Open Channels',
      to: '/channels',
    });
  }

  if (input.channelUnlocated > 0) {
    items.push({
      key: 'channels',
      label: input.channelUnlocated === 1 ? '1 channel is not plotted' : `${input.channelUnlocated} channels are not plotted`,
      count: input.channelUnlocated,
      linkLabel: 'Open Channels',
      to: '/channels',
    });
  }

  if (input.contactUnmapped > 0) {
    items.push({
      key: 'contacts',
      label: input.contactUnmapped === 1 ? '1 contact is not plotted' : `${input.contactUnmapped} contacts are not plotted`,
      count: input.contactUnmapped,
      linkLabel: 'Open Log',
      to: '/log',
    });
  }

  return items;
}

export function mapNotPlottedBadge(itemCount: number): HeaderBadge | undefined {
  if (itemCount <= 0) {
    return undefined;
  }

  return {
    label: itemCount > 1 ? `${itemCount} not plotted` : 'Not plotted',
    color: 'warning',
    icon: 'i-lucide-map-pin-off',
  };
}

export function mapLayerPlottableCounts(input: {
  repeaters: number;
  channels: number;
  contacts: number;
  aprs: number;
  stations: number;
  trips: number;
}): Record<MapPageLayerControlKey, number> {
  return {
    repeaters: input.repeaters,
    channels: input.channels,
    log: input.contacts,
    aprs: input.aprs,
    stations: input.stations,
    trips: input.trips,
  };
}