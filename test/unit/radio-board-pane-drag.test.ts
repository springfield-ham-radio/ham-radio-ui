// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { pointerDownOnInteractiveControl } from '../../app/utils/radio-board-pane-drag.ts';

describe('radio board pane drag', () => {
  it('treats the sidebar grip button as a drag handle, not an interactive blocker', () => {
    const grip = document.createElement('button');
    grip.type = 'button';
    grip.classList.add('v4-sidebar-radio-grip');
    const icon = document.createElement('span');
    grip.append(icon);

    expect(pointerDownOnInteractiveControl(grip, grip)).toBe(false);
    expect(pointerDownOnInteractiveControl(icon, grip)).toBe(false);
  });

  it('blocks drag when pointerdown targets a different button', () => {
    const header = document.createElement('header');
    const hideButton = document.createElement('button');
    header.append(hideButton);

    expect(pointerDownOnInteractiveControl(hideButton, header)).toBe(true);
  });
});
