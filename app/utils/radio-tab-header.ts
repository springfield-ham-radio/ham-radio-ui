import type { TabsItem } from '@nuxt/ui';

export interface RadioTabHeaderBadge {
  label: string;
  color: 'success' | 'neutral' | 'warning' | 'error';
  icon?: string;
  tooltip?: string;
}

export const radioTabHeaderBandClass =
  'shrink-0 relative z-20 bg-elevated border-b border-default dark:border-muted px-4';

export const radioTabHeaderShadowClass = 'shadow-sm transition-shadow';

export const radioSubTabsProps = {
  variant: 'pill' as const,
  color: 'primary' as const,
  size: 'sm' as const,
  content: false as const,
};

export const radioSubTabsUi = {
  root: 'items-start',
  list: 'w-auto bg-transparent p-0 gap-1',
  trigger: 'px-3 data-[state=inactive]:text-muted hover:text-highlighted data-[state=active]:text-primary',
  indicator: 'bg-primary/15 ring-1 ring-primary/40 shadow-none rounded-md',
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
