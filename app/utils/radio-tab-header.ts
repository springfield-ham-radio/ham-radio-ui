import type { TabsItem } from '@nuxt/ui';
import { headerBorderClass, tabHeaderPillsUi, type HeaderBadge } from '~/utils/header-ui';

export type RadioTabHeaderBadge = HeaderBadge;

export const radioTabHeaderBandClass = `relative z-20 shrink-0 bg-elevated ${headerBorderClass} px-4`;

export { tabHeaderPillsUi as radioSubTabsUi };

export const radioSubTabsProps = {
  variant: 'pill' as const,
  color: 'primary' as const,
  size: 'sm' as const,
  content: false as const,
};

function radioTabValues(tabs: TabsItem[] | undefined): string[] {
  if (!tabs) {
    return [];
  }

  return tabs
    .map((item) => item.value)
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
}

/** When the active value is missing from tabs, pick the first tab value. */
export function healRadioTabModel(active: string | undefined, tabs: TabsItem[] | undefined): string | undefined {
  const values = radioTabValues(tabs);

  if (values.length === 0) {
    return active;
  }

  if (active && values.includes(active)) {
    return active;
  }

  return values[0];
}
