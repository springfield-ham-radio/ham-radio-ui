import type { HeaderBadge } from '~/utils/header-ui';

export const MAP_PAGE_HELP =
  'Repeaters, library channels, contacts, stations, trips, and heard APRS from your stored data. Layers and the legend are below the header.';

export function mapPageStatusLine(
  repeaterCount: number,
  channelCount: number,
  contactPlottedCount: number,
): string {
  return `${repeaterCount} repeaters · ${channelCount} channels · ${contactPlottedCount} contacts plotted`;
}

export function mapNotPlottedBadge(messages: string[]): HeaderBadge | undefined {
  const filtered = messages.map((message) => message.trim()).filter((message) => message.length > 0);

  if (filtered.length === 0) {
    return undefined;
  }

  return {
    label: filtered.length === 1 ? 'Not plotted' : `${filtered.length} not plotted`,
    color: 'warning',
    icon: 'i-lucide-map-pin-off',
    tooltip: filtered.join(' '),
  };
}
