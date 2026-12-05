import type { TabsItem } from '@nuxt/ui';

export const controlSubTabWhenDebugHidden = 'control';

/** CAT Control/Debug pills; Debug is omitted when Show debug tabs is off. */
export function catSubTabs(showDebug: boolean): TabsItem[] {
  const tabs: TabsItem[] = [
    { label: 'Control', value: 'control' },
    { label: 'Debug', value: 'debug' },
  ];

  if (showDebug) {
    return tabs;
  }

  return tabs.filter((item) => item.value !== 'debug');
}