export type DriverPageShortcutAction = 'save' | 'save-copy' | 'open-file';

export type DriverFileMenuAction = DriverPageShortcutAction;

const SAVE_CHORD = new Set(['s', 'S']);
const OPEN_CHORD = new Set(['o', 'O']);

function modifierHeld(event: KeyboardEvent): boolean {
  return event.metaKey || event.ctrlKey;
}

export function driverPageShortcutAction(
  event: KeyboardEvent,
  options: { overlayOpen: boolean },
): DriverPageShortcutAction | undefined {
  if (event.repeat || options.overlayOpen) {
    return undefined;
  }

  if (!modifierHeld(event)) {
    return undefined;
  }

  if (event.altKey) {
    return undefined;
  }

  if (SAVE_CHORD.has(event.key)) {
    return event.shiftKey ? 'save-copy' : 'save';
  }

  if (!event.shiftKey && OPEN_CHORD.has(event.key)) {
    return 'open-file';
  }

  return undefined;
}

export function driverFileMenuAction(
  menuId: string,
  path: string,
  overlayOpen: boolean,
): DriverFileMenuAction | undefined {
  if (path !== '/driver' || overlayOpen) {
    return undefined;
  }

  if (menuId === 'save-memory') {
    return 'save';
  }

  if (menuId === 'save-memory-as') {
    return 'save-copy';
  }

  if (menuId === 'open-memory') {
    return 'open-file';
  }

  return undefined;
}