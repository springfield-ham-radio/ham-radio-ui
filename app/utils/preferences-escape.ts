import type { Router } from 'vue-router';
import { isEditableShortcutTarget } from '~/utils/app-keyboard-shortcuts';
import { exitPreferences } from '~/utils/preferences-toggle';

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

/** Window keydown handler so Reka UI overlays receive un-prevented Escape first. */
export function handlePreferencesEscapeKeydown(event: KeyboardEvent, router: Router, routePath: string): void {
  if (event.key !== 'Escape') {
    return;
  }

  if (event.defaultPrevented) {
    return;
  }

  if (!routePath.startsWith('/preferences')) {
    return;
  }

  if (!shouldExitPreferencesOnEscape(event.target instanceof Element ? event.target : null)) {
    return;
  }

  event.preventDefault();
  exitPreferences(router);
}
