import { isTypingTarget } from '~/utils/keyboard-typing-target';

export type LogPageShortcutAction = 'focus-search' | 'new-contact' | 'toggle-map' | 'clear-selection';

export function logPageShortcutAction(
  event: KeyboardEvent,
  options: { overlayOpen: boolean },
): LogPageShortcutAction | undefined {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
    return undefined;
  }

  if (isTypingTarget(event.target)) {
    return undefined;
  }

  if (event.key === 'Escape') {
    if (options.overlayOpen) {
      return undefined;
    }

    return 'clear-selection';
  }

  if (options.overlayOpen) {
    return undefined;
  }

  if (event.key === '/') {
    return 'focus-search';
  }

  if (event.key === 'n' || event.key === 'N') {
    return 'new-contact';
  }

  if (event.key === 'm' || event.key === 'M') {
    return 'toggle-map';
  }

  return undefined;
}
