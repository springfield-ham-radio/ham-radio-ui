import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('AppShellSidebar keyboard hint markup', () => {
  it('shows open-radio shortcut hints and hover pop-out affordance', () => {
    const sidebar = readFileSync(join(process.cwd(), 'app/components/shell/AppShellSidebar.vue'), 'utf8');
    const shellCss = readFileSync(join(process.cwd(), 'app/assets/css/v4-shell.css'), 'utf8');
    const palette = readFileSync(join(process.cwd(), 'app/components/shell/CommandPaletteModal.vue'), 'utf8');

    expect(sidebar).toContain('v4-sidebar-open-radio-row');
    expect(sidebar).toContain('v4-sidebar-open-radio-trailing');
    expect(sidebar).toContain('v4-sidebar-radio-shortcut-hint');
    expect(sidebar).toContain('v4-sidebar-radio-popout-slot');
    expect(sidebar).toContain('sidebarOpenRadioShortcutHint');
    expect(sidebar).toContain('aria-label="Pop out radio"');

    expect(shellCss).toContain('.v4-sidebar-open-radio-trailing');
    expect(shellCss).toContain('.v4-sidebar-open-radio-row:hover .v4-sidebar-radio-popout-slot');
    expect(shellCss).toContain('.v4-sidebar-open-radio-row:focus-within .v4-sidebar-radio-popout-slot');

    expect(palette).toContain('navigationShortcutSummaryLines');
    expect(palette).toContain('command-palette-shortcut-hints');
  });
});
