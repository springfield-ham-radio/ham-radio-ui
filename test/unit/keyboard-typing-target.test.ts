// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { isOverlayOpenInDocument, isTypingTarget } from '../../app/utils/keyboard-typing-target.ts';

describe('keyboard-typing-target', () => {
  it('detects inputs, textareas, selects, and contenteditable elements', () => {
    expect(isTypingTarget(document.createElement('input'))).toBe(true);
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
    expect(isTypingTarget(document.createElement('select'))).toBe(true);

    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    expect(isTypingTarget(editable)).toBe(true);

    expect(isTypingTarget(document.createElement('button'))).toBe(false);
  });

  it('detects open overlays in the document', () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);

    expect(isOverlayOpenInDocument()).toBe(true);
    dialog.remove();
    expect(isOverlayOpenInDocument()).toBe(false);
  });

  it('ignores non-modal dialogs such as inspectors', () => {
    const panel = document.createElement('section');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    document.body.append(panel);

    expect(isOverlayOpenInDocument()).toBe(false);
    panel.remove();
  });
});
