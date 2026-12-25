import { isOverlayOpenInDocument, isTypingTarget } from '~/utils/keyboard-typing-target';

export function aprsStationSearchShortcut(event: KeyboardEvent): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'f') {
    return false;
  }

  if (isOverlayOpenInDocument() || isTypingTarget(event.target)) {
    return false;
  }

  event.preventDefault();

  return true;
}

export function aprsStationSearchShortcutLabel(mac: boolean): string {
  return mac ? '⌘F' : 'Ctrl+F';
}
