export const SPLIT_GUTTER_PX = 12;
export const SPLIT_MIN_PANE_WIDTH_PX = 360;
export const SPLIT_CANVAS_PADDING = { top: 6, right: 8, bottom: 8, left: 8 } as const;
export const SPLIT_RATIO_RESET_PERCENT = 50;

export type SplitResizeKey = 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End' | 'Enter';

export function splitInnerWidth(containerWidth: number): number {
  return Math.max(
    0,
    containerWidth - SPLIT_CANVAS_PADDING.left - SPLIT_CANVAS_PADDING.right,
  );
}

/** Left pane share of the track between panes (0–100, for ARIA). */
export function splitRatioPercentBounds(innerWidth: number): { min: number; max: number } {
  const track = innerWidth - SPLIT_GUTTER_PX;

  if (track <= 0) {
    return { min: 0, max: 100 };
  }

  const minPercent = Math.ceil((SPLIT_MIN_PANE_WIDTH_PX / track) * 100);
  const maxPercent = 100 - minPercent;

  if (minPercent > maxPercent) {
    return { min: SPLIT_RATIO_RESET_PERCENT, max: SPLIT_RATIO_RESET_PERCENT };
  }

  return { min: minPercent, max: maxPercent };
}

export function clampSplitRatioPercent(percent: number, innerWidth: number): number {
  const { min, max } = splitRatioPercentBounds(innerWidth);
  return Math.min(max, Math.max(min, percent));
}

export function splitRatioAfterKeyboard(
  current: number,
  key: SplitResizeKey,
  innerWidth: number,
  shiftKey: boolean,
): number {
  const { min } = splitRatioPercentBounds(innerWidth);

  switch (key) {
    case 'ArrowLeft':
      return clampSplitRatioPercent(current - (shiftKey ? 10 : 2), innerWidth);
    case 'ArrowRight':
      return clampSplitRatioPercent(current + (shiftKey ? 10 : 2), innerWidth);
    case 'Home':
      return min;
    case 'End':
      return splitRatioPercentBounds(innerWidth).max;
    case 'Enter':
      return SPLIT_RATIO_RESET_PERCENT;
    default:
      return current;
  }
}

export function splitLeftPaneWidthPx(innerWidth: number, leftPercent: number): number {
  const track = Math.max(0, innerWidth - SPLIT_GUTTER_PX);
  const clamped = clampSplitRatioPercent(leftPercent, innerWidth);
  return (clamped / 100) * track;
}

export function splitRatioFromPointerX(
  innerWidth: number,
  pointerXInRow: number,
  rowPaddingLeft = 0,
): number {
  const track = Math.max(0, innerWidth - SPLIT_GUTTER_PX);
  if (track <= 0) {
    return SPLIT_RATIO_RESET_PERCENT;
  }

  const x = pointerXInRow - rowPaddingLeft;
  const percent = (x / track) * 100;
  return clampSplitRatioPercent(percent, innerWidth);
}

export const SPLIT_RESIZE_SEPARATOR_LABEL = 'Resize panes';
