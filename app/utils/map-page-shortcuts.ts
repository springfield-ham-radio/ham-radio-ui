import { isOverlayOpenInDocument, isTypingTarget } from '~/utils/keyboard-typing-target';

export type MapPageShortcutAction = 'focus-search' | 'close-inspector';

export function mapPageShortcutAction(
  event: KeyboardEvent,
  options: { inspectorOpen: boolean; overlayOpen?: boolean },
): MapPageShortcutAction | undefined {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
    return undefined;
  }

  if (isTypingTarget(event.target)) {
    return undefined;
  }

  // Open menus, listboxes, and modal dialogs own Escape and `/` while mounted.
  if (options.overlayOpen ?? isOverlayOpenInDocument()) {
    return undefined;
  }

  if (event.key === 'Escape') {
    return options.inspectorOpen ? 'close-inspector' : undefined;
  }

  if (event.key === '/') {
    return 'focus-search';
  }

  return undefined;
}
