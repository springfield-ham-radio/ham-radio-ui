import { isOverlayOpenInDocument, isTypingTarget } from '~/utils/keyboard-typing-target';

export function aprsMessageSendShortcut(event: KeyboardEvent): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.key !== 'Enter') {
    return false;
  }

  if (isOverlayOpenInDocument()) {
    return false;
  }

  if (isTypingTarget(event.target)) {
    event.preventDefault();

    return true;
  }

  return false;
}

export function aprsMessageRetryBadgeLabel(attempts: number, retrySeconds: number): string {
  return `${attempts} tries · ${retrySeconds}s`;
}