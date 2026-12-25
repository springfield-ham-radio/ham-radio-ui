import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { channelGroupTabMenuItems } from '../../app/utils/channel-group-tab-menu.ts';

describe('ChannelGroupTabs', () => {
  it('builds rename and delete group menu items', () => {
    const rename = vi.fn();
    const remove = vi.fn();
    const items = channelGroupTabMenuItems({ onRename: rename, onDelete: remove });

    expect(items[0]![0]!.label).toBe('Rename group…');
    expect(items[0]![0]!.icon).toBe('i-lucide-pencil');
    expect(items[1]![0]!.label).toBe('Delete group');
    expect(items[1]![0]!.color).toBe('error');

    items[0]![0]!.onSelect?.({} as never);
    items[1]![0]!.onSelect?.({} as never);
    expect(rename).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('uses UTabs with accessible trailing menu trigger for toolbar group actions', () => {
    const source = readFileSync(new URL('../../app/components/ChannelGroupTabs.vue', import.meta.url), 'utf8');

    expect(source).toContain('<UTabs');
    expect(source).not.toContain('TabsRoot');
    expect(source).not.toContain('TabsTrigger');
    expect(source).toContain('<UContextMenu');
    expect(source).toContain('role="button"');
    expect(source).not.toMatch(/<template #trailing[\s\S]*<button/);
    expect(source).toContain('aria-haspopup="menu"');
    expect(source).toContain(':aria-label="`${(item as ChannelGroupTabItem).group!.name} group actions`"');
    expect(source).toContain('onTabsKeydownCapture');
    expect(source).toContain("event.key !== 'ContextMenu'");
    expect(source).toContain("event.key === 'F10'");
    expect(source).toContain('v4-channel-group-tab-indicator');
    expect(source).toContain('v4-channel-group-tab-count');
    expect(source).toContain('#trailing');
  });

  it('keeps inline UTabs when canEditGroup is not provided', () => {
    const source = readFileSync(new URL('../../app/components/ChannelGroupTabs.vue', import.meta.url), 'utf8');

    expect(source).toContain('v-if="!useToolbarGroupActions"');
    expect(source).toContain('canEditGroup !== undefined');
  });
});

describe('channel group tab menu button visibility', () => {
  it('hides the active tab menu trigger at rest and reveals it on hover, focus, or open', () => {
    const css = readFileSync(new URL('../../app/assets/css/v4-shell.css', import.meta.url), 'utf8');

    expect(css).toMatch(
      /\.v4-channel-group-tab-trigger\[data-state='active'\] \.v4-channel-group-tab-menu-button[\s\S]*?opacity:\s*0/,
    );
    expect(css).toContain(
      ".v4-channel-group-tab-trigger[data-state='active']:hover .v4-channel-group-tab-menu-button",
    );
    expect(css).toContain(
      ".v4-channel-group-tab-trigger[data-state='active']:focus-visible .v4-channel-group-tab-menu-button",
    );
    expect(css).not.toMatch(
      /\.v4-channel-group-tab-trigger\[data-state='active'\]:focus-within \.v4-channel-group-tab-menu-button/,
    );
    expect(css).toContain('.v4-channel-group-tab-menu-button[data-state=\'open\']');
    expect(css).toContain('.v4-channel-group-tab-menu-button[aria-expanded=\'true\']');
    expect(css).toMatch(/\.v4-channel-group-tab-menu-button\[aria-expanded='true'\][\s\S]*?opacity:\s*1/);
  });
});

describe('channels table zebra striping', () => {
  it('uses ui background tokens for odd and even rows', () => {
    const source = readFileSync(new URL('../../app/assets/css/v4-shell.css', import.meta.url), 'utf8');

    expect(source).toContain('--v4-channels-row-odd: var(--ui-bg');
    expect(source).toContain('--v4-channels-row-even');
    expect(source).not.toContain('var(--color-default)');
  });
});

describe('channels page group toolbar', () => {
  it('does not expose separate Rename or overflow bar buttons', () => {
    const source = readFileSync(new URL('../../app/pages/channels.vue', import.meta.url), 'utf8');
    const toolbar = source.slice(
      source.indexOf('data-test="channels-group-toolbar"'),
      source.indexOf('data-test="channels-library-toolbar"'),
    );

    expect(toolbar).not.toContain('label="Rename"');
    expect(toolbar).not.toContain('groupOverflowMenuItems');
    expect(toolbar).not.toContain('aria-label="Group actions"');
    expect(source).toContain('@rename-group="openRenameGroup"');
    expect(source).toContain('@delete-group="requestDeleteGroup"');
  });
});