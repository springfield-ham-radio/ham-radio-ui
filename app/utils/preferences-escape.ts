import { isEditableShortcutTarget } from '~/utils/app-keyboard-shortcuts';

export const PREFERENCES_OVERLAY_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]';

export function preferencesBlockingOverlayOpen(root: ParentNode = document): boolean {
  return root.querySelector(PREFERENCES_OVERLAY_SELECTOR) !== null;
}

export function shouldExitPreferencesOnEscape(
  activeElement: Element | null,
  root: ParentNode = document,
): boolean {
  if (preferencesBlockingOverlayOpen(root)) {
    return false;
  }

  if (isEditableShortcutTarget(activeElement)) {
    return false;
  }

  return true;
}