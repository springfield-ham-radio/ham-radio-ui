/** ⌘↩ / Ctrl+Enter inside the APRS message composer. Bind on the composer itself, not on window. */
export function aprsMessageSendShortcut(event: KeyboardEvent): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.key !== 'Enter' || event.isComposing || event.repeat) {
    return false;
  }

  event.preventDefault();

  return true;
}

export function aprsMessageSendShortcutLabel(mac: boolean): string {
  return mac ? '⌘↩ send' : 'Ctrl+Enter send';
}

export function aprsMessageRetryBadgeLabel(attempts: number, retrySeconds: number): string {
  return `${attempts} tries · ${retrySeconds}s`;
}
