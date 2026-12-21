// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { isTypingTarget } from '../../app/utils/keyboard-typing-target.ts';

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
});
