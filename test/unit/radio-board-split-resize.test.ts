// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import RadioBoardSplitPanes from '../../app/components/shell/RadioBoardSplitPanes.vue';
import {
  SPLIT_RATIO_RESET_PERCENT,
  SPLIT_RESIZE_SEPARATOR_LABEL,
  clampSplitRatioPercent,
  splitInnerWidth,
  splitRatioAfterKeyboard,
  splitRatioPercentBounds,
} from '../../app/utils/radio-board-split-resize.ts';

describe('radio board split resize', () => {
  const inner = 1200;

  it('computes min/max ratio from ~360px minimum pane width', () => {
    expect(splitRatioPercentBounds(inner)).toEqual({ min: 31, max: 69 });
    expect(clampSplitRatioPercent(10, inner)).toBe(31);
    expect(clampSplitRatioPercent(90, inner)).toBe(69);
  });

  it('tracks inner width minus canvas padding', () => {
    expect(splitInnerWidth(1216)).toBe(inner);
  });

  it('adjusts ratio with keyboard shortcuts', () => {
    expect(splitRatioAfterKeyboard(50, 'ArrowLeft', inner, false)).toBe(48);
    expect(splitRatioAfterKeyboard(50, 'ArrowRight', inner, false)).toBe(52);
    expect(splitRatioAfterKeyboard(50, 'ArrowLeft', inner, true)).toBe(40);
    expect(splitRatioAfterKeyboard(50, 'ArrowRight', inner, true)).toBe(60);
    expect(splitRatioAfterKeyboard(50, 'Home', inner, false)).toBe(31);
    expect(splitRatioAfterKeyboard(50, 'End', inner, false)).toBe(69);
    expect(splitRatioAfterKeyboard(40, 'Enter', inner, false)).toBe(SPLIT_RATIO_RESET_PERCENT);
  });

  it('exposes separator ARIA attributes and resets on double-click', async () => {
    const wrapper = mount(RadioBoardSplitPanes, {
      props: { leftFocused: true, rightFocused: false },
      slots: { left: '<div data-test="left" />', right: '<div data-test="right" />' },
    });

    const handle = wrapper.get('[role="separator"]');
    expect(handle.attributes('aria-orientation')).toBe('vertical');
    expect(handle.attributes('tabindex')).toBe('0');
    expect(handle.attributes('aria-label')).toBe(SPLIT_RESIZE_SEPARATOR_LABEL);
    expect(handle.attributes('aria-valuenow')).toBe(String(SPLIT_RATIO_RESET_PERCENT));
    expect(handle.attributes('aria-valuemin')).toBeDefined();
    expect(handle.attributes('aria-valuemax')).toBeDefined();
    expect(handle.classes()).toContain('v4-split-resize-handle');

    await handle.trigger('keydown', { key: 'ArrowRight' });
    await handle.trigger('keydown', { key: 'Enter' });
    await handle.trigger('dblclick');
    expect(handle.attributes('aria-valuenow')).toBe(String(SPLIT_RATIO_RESET_PERCENT));
  });
});
