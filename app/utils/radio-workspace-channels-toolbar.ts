export const RADIO_CHANNELS_CONTAINER_BREAKPOINT_PX = 760;

export function channelSearchActive(search: string): boolean {
  return search.trim().length > 0;
}

export function channelFilterActive(search: string, warningsOnly: boolean, zoneFilterActive = false): boolean {
  return channelSearchActive(search) || warningsOnly || zoneFilterActive;
}

export interface ChannelRowPrivilegeFilter {
  privilegeWarning?: unknown;
}

export function filterChannelTableRows<T extends ChannelRowPrivilegeFilter>(
  rows: readonly T[],
  search: string,
  warningsOnly: boolean,
  matchesSearch: (row: T, query: string) => boolean,
): T[] {
  let filtered = [...rows];

  if (channelSearchActive(search)) {
    filtered = filtered.filter((row) => matchesSearch(row, search));
  }

  if (warningsOnly) {
    filtered = filtered.filter((row) => Boolean(row.privilegeWarning));
  }

  return filtered;
}

export function channelFilterSummary(filteredCount: number, totalCount: number, filterActive: boolean): string {
  if (!filterActive || totalCount === 0) {
    return '';
  }

  return `Showing ${filteredCount} of ${totalCount}`;
}

export function channelTableEmptyMessage(
  filterActive: boolean,
  totalCount: number,
  warningsOnly: boolean,
): string {
  if (!filterActive || totalCount === 0) {
    return 'No channels in this memory.';
  }

  if (warningsOnly) {
    return 'No channels with transmit-privilege warnings.';
  }

  return 'No channels match that search.';
}

export function shouldResetWarningsOnlyFilter(options: {
  outOfClassCount: number;
  privilegeValue: string | undefined;
  previousPrivilegeValue?: string | undefined;
}): boolean {
  if (options.outOfClassCount === 0 || options.privilegeValue === undefined) {
    return true;
  }

  const previous = options.previousPrivilegeValue;

  return previous !== undefined && previous !== options.privilegeValue;
}

export function memoryUndoTooltipText(mac: boolean, label?: string | null): string {
  const shortcut = mac ? '⌘Z' : 'Ctrl+Z';
  const verb = label?.trim() ? `Undo ${label.trim()}` : 'Undo';

  return `${verb} (${shortcut})`;
}

export function memoryRedoTooltipText(mac: boolean, label?: string | null): string {
  const shortcut = mac ? '⇧⌘Z' : 'Ctrl+Shift+Z';
  const verb = label?.trim() ? `Redo ${label.trim()}` : 'Redo';

  return `${verb} (${shortcut})`;
}

export function warningsOnlyToggleLabel(outOfClassCount: number, narrow: boolean): string {
  if (narrow) {
    return `Warnings (${outOfClassCount})`;
  }

  return 'Show only warnings';
}

export const V4_CHANNELS_TOOLBAR_DARK_WARNING_BORDER = '#d97706';
export const V4_CHANNELS_SELECTION_BAR_DARK_SECONDARY_BORDER = '#8a8a98';
