import type { TabsItem } from '@nuxt/ui';

export type AppSectionId =
  | 'radio'
  | 'channels'
  | 'log'
  | 'map'
  | 'propagation'
  | 'wavebench'
  | 'reference'
  | 'driver'
  | 'sniffer';

export interface AppSectionDefinition {
  id: AppSectionId;
  label: string;
  icon: string;
  path: string;
}

export const APP_SECTIONS: readonly AppSectionDefinition[] = [
  { id: 'radio', label: 'Radio', icon: 'i-lucide-radio', path: '/' },
  { id: 'channels', label: 'Channels', icon: 'i-lucide-library', path: '/channels' },
  { id: 'log', label: 'Log', icon: 'i-lucide-notebook-pen', path: '/log' },
  { id: 'map', label: 'Map', icon: 'i-lucide-map', path: '/map' },
  { id: 'propagation', label: 'Propagation', icon: 'i-lucide-sun', path: '/propagation' },
  { id: 'wavebench', label: 'WaveBench', icon: 'i-lucide-audio-waveform', path: '/wavebench' },
  { id: 'reference', label: 'Reference', icon: 'i-lucide-book-open', path: '/reference' },
  { id: 'driver', label: 'Driver', icon: 'i-lucide-cpu', path: '/driver' },
  { id: 'sniffer', label: 'Sniffer', icon: 'i-lucide-audio-lines', path: '/sniffer' },
] as const;

const SECTION_BY_ID = new Map(APP_SECTIONS.map((section) => [section.id, section]));

export function sectionDefinition(id: AppSectionId): AppSectionDefinition {
  return SECTION_BY_ID.get(id) ?? APP_SECTIONS[0];
}

/** @deprecated Use sectionDefinition */
export function appSectionMeta(section: AppSectionId): AppSectionDefinition {
  return sectionDefinition(section);
}

export interface AppSectionNavOptions {
  driverDevelopment?: boolean;
  snifferTab?: boolean;
  snifferCapturing?: boolean;
}

const MAIN_SECTION_IDS: readonly AppSectionId[] = [
  'radio',
  'channels',
  'log',
  'map',
  'propagation',
  'wavebench',
  'reference',
];

/** Top app nav pills, shared by AppHeader. */
export function appSectionNavItems(options: AppSectionNavOptions = {}): TabsItem[] {
  const items: TabsItem[] = MAIN_SECTION_IDS.map((id) => {
    const section = sectionDefinition(id);

    return {
      label: section.label,
      icon: section.icon,
      value: section.id,
    };
  });

  if (options.driverDevelopment) {
    const driver = sectionDefinition('driver');
    items.push({ label: driver.label, icon: driver.icon, value: driver.id });
  }

  if (options.snifferTab) {
    const sniffer = sectionDefinition('sniffer');
    items.push({
      label: sniffer.label,
      icon: sniffer.icon,
      value: sniffer.id,
      ...(options.snifferCapturing ? { badge: '●' } : {}),
    });
  }

  return items;
}

/** Resolve the active section from a route path. */
export function sectionForPath(path: string): AppSectionId {
  if (path.startsWith('/channels')) {
    return 'channels';
  }

  if (path.startsWith('/log')) {
    return 'log';
  }

  if (path.startsWith('/map')) {
    return 'map';
  }

  if (path.startsWith('/propagation')) {
    return 'propagation';
  }

  if (path.startsWith('/wavebench')) {
    return 'wavebench';
  }

  if (path.startsWith('/reference')) {
    return 'reference';
  }

  if (path.startsWith('/driver')) {
    return 'driver';
  }

  if (path.startsWith('/sniffer')) {
    return 'sniffer';
  }

  return 'radio';
}

/** @deprecated Use sectionForPath */
export function appSectionIdFromPath(path: string): AppSectionId {
  return sectionForPath(path);
}