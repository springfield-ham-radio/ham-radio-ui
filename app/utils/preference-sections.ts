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
  'developer',
] as const;

export type PreferenceSectionId = (typeof PREFERENCE_SECTION_IDS)[number];

const VALID_SECTIONS = new Set<string>(PREFERENCE_SECTION_IDS);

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
