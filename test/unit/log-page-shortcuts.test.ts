// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { logPageShortcutAction } from '../../app/utils/log-page-shortcuts.ts';

describe('log-page-shortcuts', () => {
  it('maps page shortcuts when overlays are closed', () => {
    expect(logPageShortcutAction(new KeyboardEvent('keydown', { key: '/' }), { overlayOpen: false })).toBe('focus-search');
    expect(logPageShortcutAction(new KeyboardEvent('keydown', { key: 'n' }), { overlayOpen: false })).toBe('new-contact');
    expect(logPageShortcutAction(new KeyboardEvent('keydown', { key: 'M' }), { overlayOpen: false })).toBe('toggle-map');
    expect(logPageShortcutAction(new KeyboardEvent('keydown', { key: 'Escape' }), { overlayOpen: false })).toBe('clear-selection');
  });

  it('ignores shortcuts inside typing targets and open overlays', () => {
    const input = document.createElement('input');
    const typingEvent = new KeyboardEvent('keydown', { key: 'n', bubbles: true });
    Object.defineProperty(typingEvent, 'target', { value: input });

    expect(logPageShortcutAction(typingEvent, { overlayOpen: false })).toBeUndefined();
    expect(logPageShortcutAction(new KeyboardEvent('keydown', { key: 'n' }), { overlayOpen: true })).toBeUndefined();
    expect(logPageShortcutAction(new KeyboardEvent('keydown', { key: 'Escape' }), { overlayOpen: true })).toBeUndefined();
  });
});
