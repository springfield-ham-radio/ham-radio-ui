/**
 * Sub-tabs on the APRS page.
 *
 * Station details are the selected row of Stations, not their own tab.
 * Map uses that same selected callsign.
 */
const APRS_PANEL_TABS_BASE = [
  { label: 'Stations', value: 'stations' },
  { label: 'Map', value: 'map' },
  { label: 'Messages', value: 'messages' },
] as const;

/** @deprecated Raw log moved to Debug → APRS. */
export const APRS_PANEL_TABS = [...APRS_PANEL_TABS_BASE] as const;

export type AprsPanelTabValue = (typeof APRS_PANEL_TABS_BASE)[number]['value'];

export function aprsPanelTabs(): typeof APRS_PANEL_TABS {
  return [...APRS_PANEL_TABS_BASE];
}