import { describe, expect, it } from 'vitest';
import {
  columnFlexBasisAfterKeyboard,
  columnFlexBasisAfterPointerDelta,
} from '../../app/utils/radio-board-columns-resize.ts';

describe('radio board column resize', () => {
  it('moves the divider right by shrinking the right pane flex-basis', () => {
    const leftBefore = 520;
    const rightBefore = 480;
    const deltaX = 80;
    const rightAfter = columnFlexBasisAfterPointerDelta(rightBefore, deltaX, 400);

    expect(rightAfter).toBe(400);
    expect(rightAfter).toBeLessThan(rightBefore);
    expect(leftBefore + rightBefore).toBe(leftBefore + rightAfter + deltaX);
  });

  it('moves the divider left by growing the right pane flex-basis', () => {
    const rightBefore = 460;
    const rightAfter = columnFlexBasisAfterPointerDelta(rightBefore, -40, 400);

    expect(rightAfter).toBe(500);
    expect(rightAfter).toBeGreaterThan(rightBefore);
  });

  it('clamps the right pane at the minimum width', () => {
    expect(columnFlexBasisAfterPointerDelta(460, 200, 460)).toBe(460);
  });

  it('uses ArrowRight to move the divider right and ArrowLeft to move it left', () => {
    expect(columnFlexBasisAfterKeyboard(460, 'ArrowRight', false, 400)).toBe(436);
    expect(columnFlexBasisAfterKeyboard(436, 'ArrowLeft', false, 400)).toBe(460);
    expect(columnFlexBasisAfterKeyboard(540, 'ArrowRight', true, 400)).toBe(460);
  });
});
