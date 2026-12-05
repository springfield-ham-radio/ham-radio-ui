import type { TabsItem } from '@nuxt/ui';

const CARD_DEBUG_SERIAL_SUB_TAB: TabsItem = {
  label: 'Serial',
  value: 'serial',
  icon: 'i-lucide-cable',
};

const CARD_DEBUG_CAT_SUB_TAB: TabsItem = {
  label: 'CAT',
  value: 'cat',
  icon: 'i-lucide-bug',
};

const CARD_DEBUG_APRS_SUB_TAB: TabsItem = {
  label: 'APRS',
  value: 'aprs',
  icon: 'i-lucide-radio',
};

const CARD_DEBUG_HEX_SUB_TAB: TabsItem = {
  label: 'Hex Dump',
  value: 'hex',
  icon: 'i-lucide-binary',
};

export interface CardDebugSubTabInput {
  supportsCat: boolean;
  supportsAprs: boolean;
}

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

/** Card Debug tab pills: Serial, optional CAT, optional APRS, Hex Dump (when Radio Debug tab is on). */
export function cardDebugSubTabs(input: CardDebugSubTabInput): TabsItem[] {
  const tabs: TabsItem[] = [CARD_DEBUG_SERIAL_SUB_TAB];

  if (input.supportsCat) {
    tabs.push(CARD_DEBUG_CAT_SUB_TAB);
  }

  if (input.supportsAprs) {
    tabs.push(CARD_DEBUG_APRS_SUB_TAB);
  }

  tabs.push(CARD_DEBUG_HEX_SUB_TAB);

  return tabs;
}

export function driverEditorTabItems(radioDebug: boolean): TabsItem[] {
  if (!radioDebug) {
    return [...DRIVER_EDITOR_BASE_SECTIONS];
  }

  return [...DRIVER_EDITOR_BASE_SECTIONS, DRIVER_EDITOR_DEBUG_SECTION];
}

/** When the Driver editor Debug section is hidden, heal to the first section. */
export function controlSubTabWhenEditorDebugHidden(
  activeTab: string,
  radioDebug: boolean,
  fallback: string,
): string | undefined {
  if (!radioDebug && activeTab === 'debug') {
    return fallback;
  }

  return undefined;
}