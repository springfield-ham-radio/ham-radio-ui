export interface HeaderBadge {
  label: string;
  color: 'success' | 'neutral' | 'warning' | 'error';
  icon?: string;
  tooltip?: string;
}

export const headerBorderClass = 'border-b border-default dark:border-muted';

export const headerShadowClass = 'shadow-sm transition-shadow';

/** Amber-soft sub-tabs inside a radio card content toolbar. */
export const tabHeaderPillsUi = {
  root: 'items-start',
  list: 'w-auto bg-transparent p-0 gap-1',
  trigger: 'px-3 data-[state=inactive]:text-muted hover:text-highlighted data-[state=active]:text-primary',
  indicator: 'bg-primary/15 ring-1 ring-primary/40 shadow-none rounded-md',
};

/** Neutral page-level navigation pills (open radios, channel groups, and so on). */
export const pageNavPillsUi = {
  root: 'items-start',
  list: 'w-max min-w-0 flex-nowrap gap-1 bg-transparent p-0',
  trigger:
    'grow-0 shrink-0 max-w-48 data-[state=inactive]:text-muted hover:text-highlighted data-[state=active]:text-highlighted [&>span]:truncate',
  indicator: 'bg-elevated ring-1 ring-default shadow-none rounded-md',
  leadingIcon: 'shrink-0 text-current',
  trailingIcon: 'shrink-0 text-current',
};

export const pageNavPillsProps = {
  variant: 'pill' as const,
  color: 'neutral' as const,
  size: 'md' as const,
  content: false as const,
};

/** Faint primary wash over the page header band only (not radio tab headers). */
export const pageHeaderTintClass =
  "before:pointer-events-none before:absolute before:inset-0 before:bg-primary/5 before:content-['']";

export const pageHeaderBandClass = `relative isolate z-10 shrink-0 bg-default ${headerBorderClass} @container ${pageHeaderTintClass}`;
