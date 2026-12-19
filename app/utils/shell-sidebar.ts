export const SHELL_SIDEBAR_STORAGE_KEY = 'ham-radio-shell-sidebar';

export const SHELL_SIDEBAR_WIDTH_PX = 232;

export interface ShellSidebarSettings {
  collapsed: boolean;
}

export function defaultShellSidebarSettings(): ShellSidebarSettings {
  return { collapsed: false };
}

export function parseShellSidebarSettings(raw: string | null): ShellSidebarSettings {
  if (!raw) {
    return defaultShellSidebarSettings();
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaultShellSidebarSettings();
    }

    return { collapsed: (parsed as { collapsed?: unknown }).collapsed === true };
  } catch {
    return defaultShellSidebarSettings();
  }
}

export function readShellSidebarSettings(): ShellSidebarSettings {
  if (!import.meta.client) {
    return defaultShellSidebarSettings();
  }

  try {
    return parseShellSidebarSettings(localStorage.getItem(SHELL_SIDEBAR_STORAGE_KEY));
  } catch {
    return defaultShellSidebarSettings();
  }
}

export function writeShellSidebarSettings(settings: ShellSidebarSettings): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(SHELL_SIDEBAR_STORAGE_KEY, JSON.stringify(settings));
}

export function toggleShellSidebarCollapsed(collapsed: boolean): boolean {
  return !collapsed;
}
