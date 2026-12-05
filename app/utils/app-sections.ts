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

export interface AppSectionMeta {
  label: string;
  icon: string;
  value: AppSectionId;
}

const MAIN_SECTIONS: readonly AppSectionMeta[] = [
  { label: 'Radio', icon: 'i-lucide-radio', value: 'radio' },
  { label: 'Channels', icon: 'i-lucide-library', value: 'channels' },
  { label: 'Log', icon: 'i-lucide-notebook-pen', value: 'log' },
  { label: 'Map', icon: 'i-lucide-map', value: 'map' },
  { label: 'Propagation', icon: 'i-lucide-sun', value: 'propagation' },
  { label: 'WaveBench', icon: 'i-lucide-audio-waveform', value: 'wavebench' },
  { label: 'Reference', icon: 'i-lucide-book-open', value: 'reference' },
] as const;

const DRIVER_SECTION: AppSectionMeta = { label: 'Driver', icon: 'i-lucide-cpu', value: 'driver' };
const SNIFFER_SECTION: AppSectionMeta = { label: 'Sniffer', icon: 'i-lucide-audio-lines', value: 'sniffer' };

export function appSectionMeta(section: AppSectionId): AppSectionMeta {
  const meta = [...MAIN_SECTIONS, DRIVER_SECTION, SNIFFER_SECTION].find((entry) => entry.value === section);

  if (!meta) {
    return MAIN_SECTIONS[0];
  }

  return meta;
}

export interface AppSectionNavOptions {
  driverDevelopment?: boolean;
  snifferTab?: boolean;
  snifferCapturing?: boolean;
}

/** Top app nav pills, shared by AppHeader. */
export function appSectionNavItems(options: AppSectionNavOptions = {}): TabsItem[] {
  const items: TabsItem[] = MAIN_SECTIONS.map((section) => ({ ...section }));

  if (options.driverDevelopment) {
    items.push({ ...DRIVER_SECTION });
  }

  if (options.snifferTab) {
    items.push({
      ...SNIFFER_SECTION,
      ...(options.snifferCapturing ? { badge: '●' } : {}),
    });
  }

  return items;
}

/** Resolve the active section from a route path. */
export function appSectionIdFromPath(path: string): AppSectionId {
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