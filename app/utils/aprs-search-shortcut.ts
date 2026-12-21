import { isOverlayOpenInDocument, isTypingTarget } from '~/utils/keyboard-typing-target';

export function aprsStationSearchShortcut(event: KeyboardEvent): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'f') {
    return false;
  }

  if (isOverlayOpenInDocument() || isTypingTarget(event.target)) {
    return false;
  }

  event.preventDefault();

  return true;
}