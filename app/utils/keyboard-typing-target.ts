/**
 * True when the event target is a text field where page shortcuts should not fire.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true;
  }

  return target.isContentEditable;
}

/**
 * True when a dialog, menu, or listbox is mounted (page shortcuts should stand down).
 */
export function isOverlayOpenInDocument(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }

  return document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]') !== null;
}
