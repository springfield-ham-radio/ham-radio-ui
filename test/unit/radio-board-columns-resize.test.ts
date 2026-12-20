import { describe, expect, it } from 'vitest';
import {
  columnFlexBasisAfterKeyboard,
  columnFlexBasisAfterPointerDelta,
} from '../../app/utils/radio-board-columns-resize.ts';

describe('radio board column resize', () => {
  it('changes flex basis from pointer delta with a minimum width', () => {
    expect(columnFlexBasisAfterPointerDelta(460, 80, 460)).toBe(540);
    expect(columnFlexBasisAfterPointerDelta(500, -40, 460)).toBe(460);
    expect(columnFlexBasisAfterPointerDelta(460, -200, 460)).toBe(460);
  });

  it('still supports keyboard resize steps', () => {
    expect(columnFlexBasisAfterKeyboard(460, 'ArrowRight', false, 460)).toBe(484);
    expect(columnFlexBasisAfterKeyboard(540, 'ArrowLeft', true, 460)).toBe(460);
  });
});
