import type { TabsItem } from '@nuxt/ui';

/**
 * Sub-tabs on the APRS page.
 *
 * Station details are the selected row of Stations, not their own tab.
 * Map uses that same selected callsign.
 */
export const APRS_PANEL_TABS = [
  { label: 'Stations', value: 'stations' },
  { label: 'Map', value: 'map' },
  { label: 'Messages', value: 'messages' },
] as const;

export type AprsPanelTabValue = (typeof APRS_PANEL_TABS)[number]['value'];

export function aprsPanelTabsWithCounts(stationCount: number, messageCount: number): TabsItem[] {
  return [
    {
      label: 'Stations',
      value: 'stations',
      badge: stationCount > 0 ? stationCount : undefined,
    },
    { label: 'Map', value: 'map' },
    {
      label: 'Messages',
      value: 'messages',
      badge: messageCount > 0 ? messageCount : undefined,
    },
  ];
}