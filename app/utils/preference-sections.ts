/** Navigable Preferences panel ids (side nav order). */
export const PREFERENCE_SECTION_IDS = [
  'appearance',
  'updates',
  'licenses',
  'radios',
  'drivers',
  'stations',
  'channels',
  'backups',
  'serial',
  'aprs',
  'callsign-lookups',
  'developer',
] as const;

export type PreferenceSectionId = (typeof PREFERENCE_SECTION_IDS)[number];

export interface PreferenceNavItem {
  id: PreferenceSectionId;
  label: string;
  icon: string;
}

/** Bryan's fixed task order; plain monochrome icons in the Settings sidebar. */
export const PREFERENCE_NAV_ITEMS: readonly PreferenceNavItem[] = [
  { id: 'appearance', label: 'Appearance', icon: 'i-lucide-palette' },
  { id: 'updates', label: 'Updates', icon: 'i-lucide-refresh-cw' },
  { id: 'licenses', label: 'Licenses', icon: 'i-lucide-id-card' },
  { id: 'radios', label: 'Radios', icon: 'i-lucide-radio' },
  { id: 'drivers', label: 'Drivers', icon: 'i-lucide-cpu' },
  { id: 'stations', label: 'Stations', icon: 'i-lucide-map-pin' },
  { id: 'channels', label: 'Channels', icon: 'i-lucide-library' },
  { id: 'backups', label: 'Backups', icon: 'i-lucide-archive' },
  { id: 'serial', label: 'Serial ports', icon: 'i-lucide-usb' },
  { id: 'aprs', label: 'APRS', icon: 'i-lucide-antenna' },
  { id: 'callsign-lookups', label: 'Callsign lookups', icon: 'i-lucide-user-search' },
  { id: 'developer', label: 'Developer', icon: 'i-lucide-wrench' },
];

const VALID_SECTIONS = new Set<string>(PREFERENCE_SECTION_IDS);

export function preferenceSectionLocation(section: PreferenceSectionId): { path: string; query?: { section: string } } {
  if (section === 'appearance') {
    return { path: '/preferences' };
  }

  return { path: '/preferences', query: { section } };
}

/**
 * Map `?section=` query values to a Preferences panel id.
 * Unknown values fall back to Appearance.
 */
export function resolvePreferenceSection(section: string | undefined | null): PreferenceSectionId {
  if (section === 'stations' || section === 'antennas') {
    return 'stations';
  }

  if (section === 'sniffer') {
    return 'developer';
  }

  if (section !== undefined && section !== null && VALID_SECTIONS.has(section)) {
    return section as PreferenceSectionId;
  }

  return 'appearance';
}
