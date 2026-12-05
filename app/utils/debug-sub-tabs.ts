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
  showSerial: boolean;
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

/** Card Debug tab pills in order: Serial, CAT, Hex Dump — each only when its gate is on. */
export function cardDebugSubTabs(options: CardDebugSubTabOptions): TabsItem[] {
  const tabs: TabsItem[] = [];

  if (options.showSerial) {
    tabs.push(CARD_DEBUG_SERIAL_SUB_TAB);
  }

  if (options.showCatDebug) {
    tabs.push(CARD_DEBUG_CAT_SUB_TAB);
  }

  if (options.showHexDump) {
    tabs.push(CARD_DEBUG_HEX_SUB_TAB);
  }

  return tabs;
}

/** Debug card tab is on when any pill gate is on. */
export function cardDebugTabVisible(options: CardDebugSubTabOptions): boolean {
  return options.showSerial || options.showCatDebug || options.showHexDump;
}

export function cardDebugPillValues(options: CardDebugSubTabOptions): string[] {
  return cardDebugSubTabs(options)
    .map((tab) => tab.value)
    .filter((value): value is string => typeof value === 'string');
}

/** First visible pill in Serial → CAT → Hex Dump order. */
export function defaultCardDebugPill(options: CardDebugSubTabOptions): string | undefined {
  return cardDebugPillValues(options)[0];
}

export function driverEditorTabItems(showDebugTabs: boolean): TabsItem[] {
  if (!showDebugTabs) {
    return [...DRIVER_EDITOR_BASE_SECTIONS];
  }

  return [...DRIVER_EDITOR_BASE_SECTIONS, DRIVER_EDITOR_DEBUG_SECTION];
}

/** When the active Debug pill is hidden, fall back to the first visible pill. */
export function cardDebugSubTabWhenHidden(activePill: string, options: CardDebugSubTabOptions): string | undefined {
  const available = cardDebugPillValues(options);

  if (available.length === 0 || available.includes(activePill)) {
    return undefined;
  }

  return available[0];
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