import {
  APP_SECTIONS,
  sectionDefinition,
  type AppSectionId,
} from '~/utils/app-sections';

export interface CommandPaletteItem {
  id: string;
  label: string;
  description?: string;
  group: string;
  to?: string;
  action?: () => void;
  keywords?: string[];
}

export const PREFERENCES_PALETTE_SECTIONS: readonly { id: string; label: string }[] = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'radios', label: 'Radios' },
  { id: 'stations', label: 'Stations' },
  { id: 'drivers', label: 'Drivers' },
  { id: 'serial', label: 'Serial ports' },
  { id: 'sniffer', label: 'Sniffer' },
  { id: 'backups', label: 'Backups' },
  { id: 'licenses', label: 'Licenses' },
  { id: 'updates', label: 'Updates' },
];

export function sectionPaletteItems(): CommandPaletteItem[] {
  return APP_SECTIONS.map((section) => ({
    id: `section-${section.id}`,
    label: section.label,
    group: 'Sections',
    to: section.path,
    keywords: [section.id],
  }));
}

export function preferencesPaletteItems(): CommandPaletteItem[] {
  return PREFERENCES_PALETTE_SECTIONS.map((section) => ({
    id: `preferences-${section.id}`,
    label: section.label,
    description: 'Preferences',
    group: 'Preferences',
    to: `/preferences?section=${encodeURIComponent(section.id)}`,
    keywords: ['preferences', 'settings', section.id],
  }));
}

export function openRadioPaletteItems(
  radios: readonly { id: string; name: string; model?: string }[],
  onSelect: (radioId: string) => void,
): CommandPaletteItem[] {
  return radios.map((radio) => ({
    id: `radio-${radio.id}`,
    label: radio.name,
    description: radio.model,
    group: 'Open radios',
    action: () => onSelect(radio.id),
    keywords: [radio.id, radio.model ?? ''].filter(Boolean),
  }));
}

export function filterPaletteItems(items: readonly CommandPaletteItem[], query: string): CommandPaletteItem[] {
  const needle = query.trim().toLowerCase();

  if (!needle) {
    return [...items];
  }

  return items.filter((item) => {
    const haystack = [item.label, item.description ?? '', item.group, ...(item.keywords ?? [])]
      .join(' ')
      .toLowerCase();

    return haystack.includes(needle);
  });
}

export function palettePathForSection(sectionId: AppSectionId): string {
  return sectionDefinition(sectionId).path;
}