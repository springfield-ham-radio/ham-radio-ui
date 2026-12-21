// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { mapPageShortcutAction } from '../../app/utils/map-page-shortcuts.ts';

describe('mapPageShortcutAction', () => {
  it('focuses search with slash when no overlay is open', () => {
    const event = new KeyboardEvent('keydown', { key: '/' });

    expect(mapPageShortcutAction(event, { overlayOpen: false })).toBe('focus-search');
  });

  it('closes the inspector on Escape when an overlay is open', () => {
    const event = new KeyboardEvent('keydown', { key: 'Escape' });

    expect(mapPageShortcutAction(event, { overlayOpen: true })).toBe('close-inspector');
  });
});