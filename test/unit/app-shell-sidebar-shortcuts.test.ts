import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('AppShellSidebar keyboard hint markup', () => {
  it('shows open-radio shortcut hints and hover pop-out affordance', () => {
    const sidebar = readFileSync(join(process.cwd(), 'app/components/shell/AppShellSidebar.vue'), 'utf8');
    const shellCss = readFileSync(join(process.cwd(), 'app/assets/css/v4-shell.css'), 'utf8');
    const palette = readFileSync(join(process.cwd(), 'app/components/shell/CommandPaletteModal.vue'), 'utf8');

    expect(sidebar).toContain('v4-sidebar-open-radio-item');
    expect(sidebar).toContain('v4-sidebar-open-radio-row');
    expect(sidebar).toContain('v4-sidebar-open-radio-actions');
    expect(sidebar).toContain('v4-sidebar-open-radio-trailing');
    expect(sidebar).toContain('v4-sidebar-radio-shortcut-hint');
    expect(sidebar).toContain('v4-sidebar-radio-popout-slot');
    expect(sidebar).toContain('sidebarOpenRadioShortcutHint');
    expect(sidebar).toContain('aria-label="Pop out radio"');

    expect(shellCss).toContain('.v4-sidebar-open-radio-trailing');
    expect(shellCss).toContain('.v4-sidebar-open-radio-item:hover .v4-sidebar-radio-popout-slot');
    expect(shellCss).toContain('.v4-sidebar-open-radio-item:focus-within .v4-sidebar-radio-popout-slot');

    expect(palette).toContain('navigationShortcutSummaryLines');
    expect(palette).toContain('command-palette-shortcut-hints');
  });

  it('renders one eye toggle per open radio row and keeps status on one line', () => {
    const sidebar = readFileSync(join(process.cwd(), 'app/components/shell/AppShellSidebar.vue'), 'utf8');
    const shellCss = readFileSync(join(process.cwd(), 'app/assets/css/v4-shell.css'), 'utf8');
    const openRadiosSection = sidebar.split('aria-label="Open radios"')[1]?.split('</ul>')[0] ?? '';

    expect(openRadiosSection).not.toContain(':name="radio.rowState === \'hidden\' ? \'i-lucide-eye-off\' : \'i-lucide-eye\'"');
    expect(openRadiosSection.match(/:icon="radio\.rowState/g)?.length).toBe(1);
    expect(openRadiosSection.match(/:name="radio\.rowState.*i-lucide-eye/g)?.length ?? 0).toBe(0);
    expect(openRadiosSection).toContain('v4-sidebar-open-radio-unsaved');
    expect(openRadiosSection).toContain('v4-sidebar-open-radio-status');
    expect(openRadiosSection).toContain('flex-nowrap');
    expect(openRadiosSection).toContain('whitespace-nowrap');
    expect(openRadiosSection).not.toContain('flex-wrap');

    expect(shellCss).toContain('.v4-sidebar-radio-grip');
    expect(openRadiosSection).toContain('hiddenOnSidebar');
    expect(openRadiosSection).not.toContain('visibilityLabel');
    expect(shellCss).toContain('.v4-sidebar-open-radio-status');
    expect(shellCss).toContain('.v4-sidebar-open-radio-row-dragging');
    expect(sidebar).toContain('usePaneReorderDragController');
    expect(sidebar).toContain('@pointerdown="startPaneReorder(radio.id, SIDEBAR_RADIO_ID_ATTR, $event)"');
    expect(sidebar).not.toContain('@pointermove="onGripPointerMove');
  });
});
