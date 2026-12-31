// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { driverFileMenuAction, driverPageShortcutAction } from '../../app/utils/driver-page-shortcuts.ts';

function keyEvent(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent('keydown', init);
}

describe('driver page shortcuts', () => {
  it('maps Cmd/Ctrl+S, Shift+S and O on the driver page', () => {
    expect(driverPageShortcutAction(keyEvent({ key: 's', ctrlKey: true }), { overlayOpen: false })).toBe('save');
    expect(driverPageShortcutAction(keyEvent({ key: 'S', metaKey: true, shiftKey: true }), { overlayOpen: false })).toBe(
      'save-copy',
    );
    expect(driverPageShortcutAction(keyEvent({ key: 'o', ctrlKey: true }), { overlayOpen: false })).toBe('open-file');
    expect(driverPageShortcutAction(keyEvent({ key: 's', ctrlKey: true, repeat: true }), { overlayOpen: false })).toBeUndefined();
    expect(driverPageShortcutAction(keyEvent({ key: 's', ctrlKey: true }), { overlayOpen: true })).toBeUndefined();
  });

  it('routes file menu events only on /driver', () => {
    expect(driverFileMenuAction('save-memory', '/driver', false)).toBe('save');
    expect(driverFileMenuAction('save-memory-as', '/driver', false)).toBe('save-copy');
    expect(driverFileMenuAction('open-memory', '/driver', false)).toBe('open-file');
    expect(driverFileMenuAction('save-memory', '/', false)).toBeUndefined();
    expect(driverFileMenuAction('open-memory', '/preferences', false)).toBeUndefined();
    expect(driverFileMenuAction('save-memory', '/driver', true)).toBeUndefined();
  });
});