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

const CARD_DEBUG_HEX_SUB_TAB: TabsItem = {
  label: 'Hex Dump',
  value: 'hex',
  icon: 'i-lucide-binary',
};

export interface CardDebugSubTabOptions {
  showCatDebug: boolean;
  showHexDump: boolean;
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

/** Card Debug tab pills: Serial always; CAT and Hex Dump when their gates are on (order: Serial, CAT, Hex Dump). */
export function cardDebugSubTabs(options: CardDebugSubTabOptions): TabsItem[] {
  const tabs: TabsItem[] = [CARD_DEBUG_SERIAL_SUB_TAB];

  if (options.showCatDebug) {
    tabs.push(CARD_DEBUG_CAT_SUB_TAB);
  }

  if (options.showHexDump) {
    tabs.push(CARD_DEBUG_HEX_SUB_TAB);
  }

  return tabs;
}

export function driverEditorTabItems(showDebugTabs: boolean): TabsItem[] {
  if (!showDebugTabs) {
    return [...DRIVER_EDITOR_BASE_SECTIONS];
  }

  return [...DRIVER_EDITOR_BASE_SECTIONS, DRIVER_EDITOR_DEBUG_SECTION];
}

/** When a Debug pill is hidden, fall back to Serial. */
export function cardDebugSubTabWhenHidden(activePill: string, options: CardDebugSubTabOptions): string | undefined {
  const available = cardDebugSubTabs(options)
    .map((tab) => tab.value)
    .filter((value): value is string => typeof value === 'string');

  if (!available.includes(activePill)) {
    return 'serial';
  }

  return undefined;
}

/** @deprecated Use cardDebugSubTabWhenHidden with full options. */
export function cardDebugSubTabWhenCatHidden(activeTab: string, showCatDebug: boolean): string | undefined {
  return cardDebugSubTabWhenHidden(activeTab, { showCatDebug, showHexDump: false });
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