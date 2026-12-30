import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  V4_CHANNELS_SELECTION_BAR_DARK_SECONDARY_BORDER,
  V4_CHANNELS_TOOLBAR_DARK_WARNING_BORDER,
  channelFilterActive,
  channelFilterSummary,
  channelTableEmptyMessage,
  filterChannelTableRows,
  memoryRedoTooltipText,
  memoryUndoTooltipText,
  shouldResetWarningsOnlyFilter,
  warningsOnlyToggleLabel,
} from '../../app/utils/radio-workspace-channels-toolbar';

type Row = { channelNumber: number; name: string; privilegeWarning?: string };

const rows: Row[] = [
  { channelNumber: 1, name: 'Two-meter', privilegeWarning: 'out' },
  { channelNumber: 2, name: 'UHF link' },
  { channelNumber: 3, name: 'FRS', privilegeWarning: 'out' },
];

function matchesSearch(row: Row, query: string): boolean {
  return row.name.toLowerCase().includes(query.trim().toLowerCase());
}

describe('radio-workspace-channels-toolbar utils', () => {
  it('combines search, warnings-only, and zone filter into channelFilterActive', () => {
    expect(channelFilterActive('', false)).toBe(false);
    expect(channelFilterActive('uhf', false)).toBe(true);
    expect(channelFilterActive('', true)).toBe(true);
    expect(channelFilterActive('uhf', true)).toBe(true);
    expect(channelFilterActive('', false, true)).toBe(true);
  });

  it('filters rows by search and warnings-only together', () => {
    expect(filterChannelTableRows(rows, 'uhf', false, matchesSearch).map((r) => r.channelNumber)).toEqual([2]);
    expect(filterChannelTableRows(rows, '', true, matchesSearch).map((r) => r.channelNumber)).toEqual([1, 3]);
    expect(filterChannelTableRows(rows, 'two', true, matchesSearch).map((r) => r.channelNumber)).toEqual([1]);
  });

  it('builds filter summary and empty states', () => {
    expect(channelFilterSummary(1, 3, true)).toBe('Showing 1 of 3');
    expect(channelFilterSummary(3, 3, false)).toBe('');
    expect(channelTableEmptyMessage(true, 3, false)).toBe('No channels match that search.');
    expect(channelTableEmptyMessage(true, 3, true)).toBe('No channels with transmit-privilege warnings.');
    expect(channelTableEmptyMessage(false, 0, false)).toBe('No channels in this memory.');
  });

  it('auto-resets warnings-only when counts or license clear', () => {
    expect(shouldResetWarningsOnlyFilter({ outOfClassCount: 0, privilegeValue: 'extra' })).toBe(true);
    expect(shouldResetWarningsOnlyFilter({ outOfClassCount: 2, privilegeValue: undefined })).toBe(true);
    expect(shouldResetWarningsOnlyFilter({ outOfClassCount: 2, privilegeValue: 'extra' })).toBe(false);
  });

  it('auto-resets warnings-only when the selected license changes', () => {
    expect(
      shouldResetWarningsOnlyFilter({
        outOfClassCount: 3,
        privilegeValue: 'general',
        previousPrivilegeValue: 'extra',
      }),
    ).toBe(true);
    expect(
      shouldResetWarningsOnlyFilter({
        outOfClassCount: 3,
        privilegeValue: 'extra',
        previousPrivilegeValue: 'extra',
      }),
    ).toBe(false);
    expect(
      shouldResetWarningsOnlyFilter({
        outOfClassCount: 3,
        privilegeValue: 'extra',
        previousPrivilegeValue: undefined,
      }),
    ).toBe(false);
  });

  it('resets stored warnings-only on mount when there are zero warnings', () => {
    expect(
      shouldResetWarningsOnlyFilter({
        outOfClassCount: 0,
        privilegeValue: 'extra',
        previousPrivilegeValue: undefined,
      }),
    ).toBe(true);
  });

  it('formats undo/redo tooltips per platform', () => {
    expect(memoryUndoTooltipText(true, 'name change')).toBe('Undo name change (⌘Z)');
    expect(memoryRedoTooltipText(true, null)).toBe('Redo (⇧⌘Z)');
    expect(memoryUndoTooltipText(false, undefined)).toBe('Undo (Ctrl+Z)');
    expect(memoryRedoTooltipText(false, 'reorder')).toBe('Redo reorder (Ctrl+Shift+Z)');
  });

  it('shortens warnings toggle label in narrow panes', () => {
    expect(warningsOnlyToggleLabel(4, false)).toBe('Show only warnings');
    expect(warningsOnlyToggleLabel(4, true)).toBe('Warnings (4)');
  });

  it('pauses drag when warnings-only filter is active (source markers)', () => {
    const source = readFileSync(join(process.cwd(), 'app/components/RadioWorkspace.vue'), 'utf8');

    expect(source).toContain('!channelFilterActive');
    expect(source).toContain('channelFilterActive.value');
    expect(source).not.toMatch(/v-if="!row\.original\.baselineOnly && !channelSearchActive"/);
  });
});

describe('RadioWorkspace channels toolbar markup', () => {
  const workspaceSource = readFileSync(join(process.cwd(), 'app/components/RadioWorkspace.vue'), 'utf8');
  const shellCss = readFileSync(join(process.cwd(), 'app/assets/css/v4-shell.css'), 'utf8');

  it('uses responsive Open/Save labels in the workspace memory actions row', () => {
    expect(workspaceSource).toContain('@container v4-radio-workspace');
    expect(workspaceSource).toContain('v4-workspace-memory-actions');
    expect(workspaceSource).not.toContain('@container v4-workspace-memory-actions');
    expect(workspaceSource).toContain('label="Open"');
    expect(workspaceSource).toContain('label="Save"');
    expect(workspaceSource).toContain('@min-[760px]:inline-flex');
    expect(workspaceSource).toContain('@min-[760px]:hidden');
    expect(workspaceSource).toContain('v4-control-8');
  });

  it('uses pane @container breakpoint and 44px toolbar row', () => {
    expect(workspaceSource).toContain('@container v4-channels-panel');
    expect(workspaceSource).toContain('v4-channels-toolbar');
    expect(workspaceSource).toContain('@max-[760px]:hidden');
    expect(workspaceSource).toContain('placeholder="Search channels…"');
    expect(workspaceSource).toContain('max-w-[260px]');
    expect(shellCss).toContain('.v4-channels-toolbar');
    expect(shellCss).toContain('height: 44px');
  });

  it('shows contextual selection bar and copy tooltip wiring', () => {
    expect(workspaceSource).toContain('v4-channel-selection-bar');
    expect(workspaceSource).toContain('v-if="selectedCount > 0"');
    expect(workspaceSource).toContain('label="Clear"');
    expect(workspaceSource).toContain('icon="i-lucide-x"');
    expect(workspaceSource).toContain('v4-selection-bar-secondary v4-control-8');
    expect(workspaceSource).toContain('variant="outline"');
    expect(workspaceSource).not.toMatch(/label="Clear"[^>]*variant="ghost"/);
    expect(workspaceSource).toContain('label="Copy to radio…"');
    expect(workspaceSource).toContain('label="Move to slot…"');
    expect(workspaceSource).toContain(':text="copyToAnotherRadioTooltip"');
    expect(workspaceSource).toContain('Open and read another radio first');
    expect(workspaceSource).toContain('saveSelectedToLibrary');
    expect(workspaceSource).toContain(':label="saveToLibrary.label"');
    expect(workspaceSource).toContain('@max-[760px]:hidden');
    expect(workspaceSource).toContain('label="Save"');
    expect(workspaceSource).toContain('{ immediate: true }');
    expect(workspaceSource).toContain('previousPrivilegeValue');
  });

  it('wires overflow menu print disable and find duplicates', () => {
    expect(workspaceSource).toContain('channelsOverflowMenuItems');
    expect(workspaceSource).toContain("label: 'Print'");
    expect(workspaceSource).toContain('radioPrintRows.value.length === 0');
    expect(workspaceSource).toContain("label: 'Find duplicates'");
    expect(workspaceSource).toContain('i-lucide-ellipsis');
  });

  it('uses accent tokens without hardcoded Signal Blue in selection bar', () => {
    expect(shellCss).toContain('var(--v4-accent-cta-bg)');
    expect(shellCss).not.toMatch(/signal-blue/);
    expect(workspaceSource).toContain('v4-accent-cta');
    expect(workspaceSource).toContain('v4-remove-outline');
  });

  it('scopes dark-mode border contrast tokens', () => {
    expect(shellCss).toContain(V4_CHANNELS_TOOLBAR_DARK_WARNING_BORDER);
    expect(shellCss).toContain(V4_CHANNELS_SELECTION_BAR_DARK_SECONDARY_BORDER);
    expect(shellCss).toMatch(/\.dark .+v4-channel-warning-banner/);
    expect(shellCss).toMatch(/\.dark .+v4-selection-bar-secondary/);
  });

  it('uses platform undo/redo tooltips from toolbar utils', () => {
    expect(workspaceSource).toContain('memoryUndoTooltip');
    expect(workspaceSource).toContain('memoryRedoTooltip');
    expect(workspaceSource).not.toMatch(/`Undo \$\{memoryUndoLabel\}`/);
  });

  it('shows warning banner with icon, status role, and filter toggle', () => {
    expect(workspaceSource).toContain('v4-channel-warning-banner');
    expect(workspaceSource).toContain('role="status"');
    expect(workspaceSource).toContain('i-lucide-triangle-alert');
    expect(workspaceSource).toContain('v4-warnings-filter-toggle');
    expect(workspaceSource).toContain(':aria-pressed="warningsOnly"');
    expect(workspaceSource).toContain('Show only warnings');
    expect(workspaceSource).toContain('Warnings ({{ outOfClassCount }})');
    expect(shellCss).toContain('.v4-warnings-filter-toggle');
    expect(shellCss).toContain('v4-accent-outline-cta');
    expect(shellCss).toContain('.v4-control-8');
    expect(shellCss).toMatch(/\.dark .+v4-accent-outline-cta[\s\S]*var\(--v4-accent-cta-bg\)/);
  });
});
