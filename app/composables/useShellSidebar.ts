import {
  readShellSidebarSettings,
  toggleShellSidebarCollapsed,
  writeShellSidebarSettings,
} from '~/utils/shell-sidebar';

export function useShellSidebar() {
  const collapsed = useState('shell-sidebar-collapsed', () => readShellSidebarSettings().collapsed);

  function persist(): void {
    writeShellSidebarSettings({ collapsed: collapsed.value });
  }

  function toggle(): void {
    collapsed.value = toggleShellSidebarCollapsed(collapsed.value);
    persist();
  }

  return {
    collapsed,
    toggle,
  };
}
