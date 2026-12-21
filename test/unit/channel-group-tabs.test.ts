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

  it('renders sibling menu button with aria attributes for editable toolbar tabs', () => {
    const source = readFileSync(new URL('../../app/components/ChannelGroupTabs.vue', import.meta.url), 'utf8');

    expect(source).toContain('aria-haspopup="menu"');
    expect(source).toContain(':aria-label="`${group.name} group actions`"');
    expect(source).toContain('Rename group…');
    expect(source).toContain('Delete group');
    expect(source).toContain('<TabsTrigger');
    expect(source).toContain('type="button"');
    expect(source).toMatch(/<\/TabsTrigger>[\s\S]*<button[\s\S]*aria-haspopup="menu"/);
    expect(source).toContain('ContextMenuRoot');
    expect(source).toContain('onEditableTabKeydown');
    expect(source).toContain("event.key === 'ContextMenu'");
    expect(source).toContain("event.key === 'F10'");
    expect(source).toContain('v-if="activeId === group.id"');
    expect(source).toContain('v4-channel-group-tab-wrap--active');
    expect(source).toContain('v4-channel-group-tab-count');
  });

  it('keeps inline UTabs when canEditGroup is not provided', () => {
    const source = readFileSync(new URL('../../app/components/ChannelGroupTabs.vue', import.meta.url), 'utf8');

    expect(source).toContain('v-if="!useToolbarGroupActions"');
    expect(source).toContain('canEditGroup !== undefined');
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