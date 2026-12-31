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
      'saveCopyAs',
    );
    expect(driverPageShortcutAction(keyEvent({ key: 'o', ctrlKey: true }), { overlayOpen: false })).toBe('openDriverFile');
    expect(driverPageShortcutAction(keyEvent({ key: 's', ctrlKey: true, repeat: true }), { overlayOpen: false })).toBeUndefined();
    expect(driverPageShortcutAction(keyEvent({ key: 's', ctrlKey: true }), { overlayOpen: true })).toBeUndefined();
    expect(driverPageShortcutAction(keyEvent({ key: 's' }), { overlayOpen: false })).toBeUndefined();
    expect(driverPageShortcutAction(keyEvent({ key: 'O', ctrlKey: true, shiftKey: true }), { overlayOpen: false })).toBeUndefined();
  });

  it('routes file menu events only on /driver', () => {
    expect(driverFileMenuAction('save-memory', '/driver')).toBe('save');
    expect(driverFileMenuAction('save-memory-as', '/driver')).toBe('saveCopyAs');
    expect(driverFileMenuAction('open-memory', '/driver')).toBe('openDriverFile');
    expect(driverFileMenuAction('save-memory', '/')).toBeUndefined();
    expect(driverFileMenuAction('open-memory', '/preferences')).toBeUndefined();
    expect(driverFileMenuAction('read-from-radio', '/driver')).toBeUndefined();
  });
});
