import { isOverlayOpenInDocument, isTypingTarget } from '~/utils/keyboard-typing-target';

export type CatShortcutAction = 'step-down' | 'step-up' | 'ptt-abort';

export function catShortcutAction(
  event: KeyboardEvent,
  options: { transmitting: boolean; focusedBand?: 0 | 1 },
): CatShortcutAction | undefined {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
    return undefined;
  }

  if (event.key === 'Escape' && options.transmitting) {
    event.preventDefault();
    return 'ptt-abort';
  }

  if (isOverlayOpenInDocument()) {
    return undefined;
  }

  if (options.focusedBand === undefined || isTypingTarget(event.target)) {
    return undefined;
  }

  if (event.key === '[') {
    event.preventDefault();
    return 'step-down';
  }

  if (event.key === ']') {
    event.preventDefault();
    return 'step-up';
  }

  return undefined;
}
