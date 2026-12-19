import { describe, expect, it } from 'vitest';
import {
  parseShellSidebarSettings,
  toggleShellSidebarCollapsed,
} from '../../app/utils/shell-sidebar.ts';

describe('shell sidebar', () => {
  it('defaults to expanded', () => {
    expect(parseShellSidebarSettings(null)).toEqual({ collapsed: false });
  });

  it('round-trips collapsed state', () => {
    expect(parseShellSidebarSettings(JSON.stringify({ collapsed: true }))).toEqual({ collapsed: true });
  });

  it('toggles collapsed state', () => {
    expect(toggleShellSidebarCollapsed(false)).toBe(true);
    expect(toggleShellSidebarCollapsed(true)).toBe(false);
  });
});
