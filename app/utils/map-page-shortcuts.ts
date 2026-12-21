import { isOverlayOpenInDocument, isTypingTarget } from '~/utils/keyboard-typing-target';

export type MapPageShortcutAction = 'focus-search' | 'close-inspector';

export function mapPageShortcutAction(
  event: KeyboardEvent,
  options: { overlayOpen: boolean },
): MapPageShortcutAction | undefined {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
    return undefined;
  }

  if (isTypingTarget(event.target)) {
    return undefined;
  }

  const overlayOpen = options.overlayOpen || isOverlayOpenInDocument();

  if (event.key === 'Escape') {
    if (overlayOpen) {
      return 'close-inspector';
    }

    return undefined;
  }

  if (overlayOpen) {
    return undefined;
  }

  if (event.key === '/') {
    return 'focus-search';
  }

  return undefined;
}