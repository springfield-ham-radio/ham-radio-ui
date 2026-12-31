import type { DriverEditorActions } from '~/composables/useDriverEditorActions';
import type { FileMenuMode } from '~/utils/file-menu-mode';

export type DriverEditorAction = keyof DriverEditorActions;

const FILE_MENU_ACTIONS: Record<string, DriverEditorAction> = {
  'save-memory': 'save',
  'save-memory-as': 'saveCopyAs',
  'open-memory': 'openDriverFile',
};

/** Browser keys on the Driver page: ⌘/Ctrl+S, ⌘/Ctrl+Shift+S, ⌘/Ctrl+O. */
export function driverPageShortcutAction(
  event: KeyboardEvent,
  options: { overlayOpen: boolean },
): DriverEditorAction | undefined {
  if (event.repeat || options.overlayOpen || event.altKey || !(event.metaKey || event.ctrlKey)) {
    return undefined;
  }

  const key = event.key.toLowerCase();

  if (key === 's') {
    return event.shiftKey ? 'saveCopyAs' : 'save';
  }

  return key === 'o' && !event.shiftKey ? 'openDriverFile' : undefined;
}

/** The driver action for a native File menu event while the File menu is in driver mode. */
export function driverFileMenuAction(menuId: string, mode: FileMenuMode): DriverEditorAction | undefined {
  return mode === 'driver' ? FILE_MENU_ACTIONS[menuId] : undefined;
}
