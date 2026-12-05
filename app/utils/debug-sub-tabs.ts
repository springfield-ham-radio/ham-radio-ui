import type { TabsItem } from '@nuxt/ui';

const CAT_CONTROL_SUB_TAB = {
  label: 'Control',
  icon: 'i-lucide-sliders-horizontal',
  slot: 'control',
  value: 'control',
} as const;

const CAT_DEBUG_SUB_TAB = {
  label: 'Debug',
  icon: 'i-lucide-bug',
  slot: 'debug',
  value: 'debug',
} as const;

const DRIVER_EDITOR_BASE_SECTIONS: TabsItem[] = [
  { label: 'Setup', value: 'setup', icon: 'i-lucide-settings' },
  { label: 'Channel', value: 'channel', icon: 'i-lucide-list' },
  { label: 'Memory', value: 'memory', icon: 'i-lucide-grid-3x3' },
  { label: 'Read', value: 'read', icon: 'i-hambench-radio-read' },
  { label: 'Write', value: 'write', icon: 'i-hambench-radio-write' },
];

const DRIVER_EDITOR_DEBUG_SECTION: TabsItem = {
  label: 'Debug',
  value: 'debug',
  icon: 'i-lucide-bug',
};

export type CatSubTabValue = typeof CAT_CONTROL_SUB_TAB.value | typeof CAT_DEBUG_SUB_TAB.value;

export function catSubTabs(showDebugTabs: boolean): (typeof CAT_CONTROL_SUB_TAB | typeof CAT_DEBUG_SUB_TAB)[] {
  if (!showDebugTabs) {
    return [CAT_CONTROL_SUB_TAB];
  }

  return [CAT_CONTROL_SUB_TAB, CAT_DEBUG_SUB_TAB];
}

export function driverEditorTabItems(showDebugTabs: boolean): TabsItem[] {
  if (!showDebugTabs) {
    return [...DRIVER_EDITOR_BASE_SECTIONS];
  }

  return [...DRIVER_EDITOR_BASE_SECTIONS, DRIVER_EDITOR_DEBUG_SECTION];
}

/** When debug sub-tabs are hidden, leave Control (or setup) selected. */
export function controlSubTabWhenDebugHidden(
  activeTab: string,
  showDebugTabs: boolean,
  fallback: string,
): string | undefined {
  if (!showDebugTabs && activeTab === 'debug') {
    return fallback;
  }

  return undefined;
}