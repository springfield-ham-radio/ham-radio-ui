// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { mapPageShortcutAction } from '../../app/utils/map-page-shortcuts.ts';

function keydown(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, ...init });
}

describe('mapPageShortcutAction', () => {
  it('focuses search with slash, even while the inspector is open', () => {
    expect(mapPageShortcutAction(keydown('/'), { inspectorOpen: false, overlayOpen: false })).toBe('focus-search');
    expect(mapPageShortcutAction(keydown('/'), { inspectorOpen: true, overlayOpen: false })).toBe('focus-search');
  });

  it('closes the inspector on Escape only when it is open', () => {
    expect(mapPageShortcutAction(keydown('Escape'), { inspectorOpen: true, overlayOpen: false })).toBe(
      'close-inspector',
    );
    expect(mapPageShortcutAction(keydown('Escape'), { inspectorOpen: false, overlayOpen: false })).toBeUndefined();
  });

  it('stands down while a menu, listbox, or modal dialog is open', () => {
    expect(mapPageShortcutAction(keydown('/'), { inspectorOpen: false, overlayOpen: true })).toBeUndefined();
    expect(mapPageShortcutAction(keydown('Escape'), { inspectorOpen: true, overlayOpen: true })).toBeUndefined();
  });

  it('ignores slash while typing and modified or repeated keys', () => {
    const input = document.createElement('input');
    document.body.append(input);
    const typing = new KeyboardEvent('keydown', { key: '/', bubbles: true });
    let action: ReturnType<typeof mapPageShortcutAction> = 'focus-search';
    input.addEventListener('keydown', (event) => {
      action = mapPageShortcutAction(event, { inspectorOpen: false, overlayOpen: false });
    });
    input.dispatchEvent(typing);
    input.remove();

    expect(action).toBeUndefined();
    expect(mapPageShortcutAction(keydown('/', { metaKey: true }), { inspectorOpen: false, overlayOpen: false })).toBeUndefined();
    expect(mapPageShortcutAction(keydown('/', { repeat: true }), { inspectorOpen: false, overlayOpen: false })).toBeUndefined();
  });

  it('treats a mounted non-modal inspector as no overlay', () => {
    const inspector = document.createElement('section');
    inspector.setAttribute('role', 'dialog');
    inspector.setAttribute('aria-modal', 'false');
    document.body.append(inspector);

    expect(mapPageShortcutAction(keydown('/'), { inspectorOpen: true })).toBe('focus-search');
    inspector.remove();
  });
});
