import type { HeaderBadge } from '~/utils/header-ui';
import { formatCount } from '~/utils/format-count';

export const MAP_PAGE_HELP =
  'Repeaters, library channels, contacts, stations, trips, and heard APRS from your stored data. Use Fit beside the header to frame plotted data. Layers and the legend sit below the header.';

export function mapPlottedContactCount(
  features: readonly { properties?: { count?: number } }[],
): number {
  return features.reduce((sum, feature) => sum + (feature.properties?.count ?? 0), 0);
}

export function mapPageStatusLine(
  repeaterCount: number,
  channelCount: number,
  contactPlottedCount: number,
): string {
  return `${formatCount(repeaterCount, 'repeater')} · ${formatCount(channelCount, 'channel')} · ${formatCount(contactPlottedCount, 'contact')} plotted`;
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

export function mapNotPlottedBadge(messages: string[], itemCount: number): HeaderBadge | undefined {
  const tooltip = messages.map((message) => message.trim()).filter((message) => message.length > 0).join(' ');

  if (itemCount <= 0 && tooltip.length === 0) {
    return undefined;
  }

  const label = itemCount > 1 ? `${itemCount} not plotted` : 'Not plotted';

  return {
    label,
    color: 'warning',
    icon: 'i-lucide-map-pin-off',
    tooltip: tooltip.length > 0 ? tooltip : undefined,
  };
}
