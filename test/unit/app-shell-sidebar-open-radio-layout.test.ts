import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('AppShellSidebar open radio row polish', () => {
  it('uses an outer gutter grip, rounded-lg cards, and stacked right-side controls', () => {
    const sidebar = readFileSync(join(process.cwd(), 'app/components/shell/AppShellSidebar.vue'), 'utf8');
    const shellCss = readFileSync(join(process.cwd(), 'app/assets/css/v4-shell.css'), 'utf8');
    const openRadiosSection = sidebar.split('aria-label="Open radios"')[1]?.split('</ul>')[0] ?? '';

    expect(openRadiosSection).toContain('v4-sidebar-open-radio-item');
    expect(openRadiosSection).toContain('v4-sidebar-open-radio-actions');
    expect(openRadiosSection).toContain('v4-sidebar-open-radio-actions-line1');
    expect(openRadiosSection).toContain('v4-sidebar-open-radio-actions-line2');
    expect(openRadiosSection).toContain('v4-sidebar-open-radio-row flex');
    expect(openRadiosSection).toContain('rounded-lg');
    expect(openRadiosSection).toContain('hiddenOnSidebar');
    expect(openRadiosSection).toContain('· Hidden');
    expect(openRadiosSection).not.toContain('visibilityLabel');
    expect(openRadiosSection).not.toContain('· Focused');
    expect(openRadiosSection).not.toContain('· Visible');
    expect(openRadiosSection).toContain('Pop out to window ·');

    expect(shellCss).toContain('.v4-sidebar-open-radio-row {');
    expect(shellCss).toContain('padding: 7px 8px 7px 10px');
    expect(shellCss).toContain('.v4-sidebar-radio-row-focused');
    expect(shellCss).toContain('#172554');
    expect(shellCss).toContain('#dbeafe');
    expect(shellCss).toContain('.v4-sidebar-open-radio-eye');
    expect(shellCss).toMatch(/\.v4-sidebar-open-radio-eye[\s\S]*1\.375rem/);
    expect(shellCss).toContain('.v4-sidebar-open-radio-item:hover .v4-sidebar-radio-grip');
    expect(shellCss).not.toMatch(/\.v4-sidebar-radio-grip[\s\S]*position:\s*absolute/);
  });
});
