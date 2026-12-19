// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  isEditableShortcutTarget,
  sectionIdForDigit,
  shouldIgnoreFieldShortcuts,
  shortcutDigitKey,
} from '../../app/utils/app-keyboard-shortcuts.ts';

describe('app keyboard shortcuts', () => {
  it('maps digits to section ids', () => {
    expect(sectionIdForDigit(1)).toBe('radio');
    expect(sectionIdForDigit(8)).toBe('driver');
    expect(sectionIdForDigit(9)).toBeUndefined();
  });

  it('builds platform shortcut keys', () => {
    expect(shortcutDigitKey(3, true)).toBe('meta_3');
    expect(shortcutDigitKey(3, false)).toBe('ctrl_3');
  });

  it('treats editable fields as shortcut blockers except command palette and sidebar', () => {
    const input = document.createElement('input');
    expect(isEditableShortcutTarget(input)).toBe(true);
    const blockedEvent = new KeyboardEvent('keydown', { key: '1', metaKey: true, bubbles: true });
    Object.defineProperty(blockedEvent, 'target', { value: input });
    expect(shouldIgnoreFieldShortcuts(blockedEvent)).toBe(true);
    const paletteEvent = new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true });
    Object.defineProperty(paletteEvent, 'target', { value: input });
    expect(shouldIgnoreFieldShortcuts(paletteEvent)).toBe(false);
  });
});
