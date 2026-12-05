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