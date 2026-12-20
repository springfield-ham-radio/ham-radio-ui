// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  canNavigateSectionByDigit,
  isEditableShortcutTarget,
  keyboardShortcutDigit,
  openRadioCycleShortcutLabels,
  openRadioDirectShortcutLabel,
  sectionIdForDigit,
  shouldIgnoreFieldShortcuts,
  shortcutDigitKey,
} from '../../app/utils/app-keyboard-shortcuts.ts';
import { navigationShortcutSummaryLines } from '../../app/utils/keyboard-shortcuts-reference.ts';

describe('app keyboard shortcuts', () => {
  it('maps digits 1–9 to fixed section ids', () => {
    expect(sectionIdForDigit(1)).toBe('radio');
    expect(sectionIdForDigit(8)).toBe('driver');
    expect(sectionIdForDigit(9)).toBe('sniffer');
    expect(sectionIdForDigit(10)).toBeUndefined();
  });

  it('keeps driver and sniffer mapped when developer panels are hidden', () => {
    expect(sectionIdForDigit(8)).toBe('driver');
    expect(sectionIdForDigit(9)).toBe('sniffer');
    expect(canNavigateSectionByDigit(8, { driverDevelopment: false, snifferTab: false })).toBeUndefined();
    expect(canNavigateSectionByDigit(9, { driverDevelopment: false, snifferTab: false })).toBeUndefined();
    expect(canNavigateSectionByDigit(7, { driverDevelopment: false, snifferTab: false })).toBe('reference');
    expect(canNavigateSectionByDigit(8, { driverDevelopment: true, snifferTab: false })).toBe('driver');
    expect(canNavigateSectionByDigit(9, { driverDevelopment: false, snifferTab: true })).toBe('sniffer');
  });

  it('builds platform shortcut keys', () => {
    expect(shortcutDigitKey(3, true)).toBe('meta_3');
    expect(shortcutDigitKey(9, false)).toBe('ctrl_9');
  });

  it('parses digits from event.code for macOS option aliases', () => {
    const macEvent = new KeyboardEvent('keydown', { code: 'Digit1', key: '¡', altKey: true, metaKey: true });
    expect(keyboardShortcutDigit(macEvent)).toBe(1);

    const digitKey = new KeyboardEvent('keydown', { code: 'Unidentified', key: '3' });
    expect(keyboardShortcutDigit(digitKey)).toBe(3);
  });

  it('formats open-radio shortcut hints per platform', () => {
    expect(openRadioDirectShortcutLabel(1, true)).toBe('⌥⌘1');
    expect(openRadioDirectShortcutLabel(2, false)).toBe('Ctrl+Alt+2');
    expect(openRadioDirectShortcutLabel(10, true)).toBeUndefined();
  });

  it('summarizes navigation shortcuts for help surfaces', () => {
    expect(navigationShortcutSummaryLines(true)).toEqual([
      '⌘1–⌘9 — sidebar sections',
      '⌥⌘1–⌥⌘9 — open radios',
      'Ctrl+Tab / Ctrl+Shift+Tab — cycle open radios',
    ]);
    expect(openRadioCycleShortcutLabels()).toEqual({ next: 'Ctrl+Tab', prev: 'Ctrl+Shift+Tab' });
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