export const COLUMN_RESIZE_STEP_PX = 24;
export const COLUMN_RESIZE_SHIFT_STEP_PX = 80;

export type ColumnResizeKey = 'ArrowLeft' | 'ArrowRight';

/**
 * Keyboard resize for the vertical separator before a pane: the stored basis is that
 * (right-hand) pane’s flex-basis. ArrowRight moves the divider toward the right, so
 * the left pane grows and this pane’s basis shrinks.
 */
export function columnFlexBasisAfterKeyboard(
  currentBasisPx: number,
  key: ColumnResizeKey,
  shiftKey: boolean,
  minBasisPx: number,
): number {
  const delta = shiftKey ? COLUMN_RESIZE_SHIFT_STEP_PX : COLUMN_RESIZE_STEP_PX;
  const next = key === 'ArrowRight' ? currentBasisPx - delta : currentBasisPx + delta;
  return Math.max(minBasisPx, next);
}

/** Pointer drag on the same separator; positive deltaX moves the divider right. */
export function columnFlexBasisAfterPointerDelta(
  startBasisPx: number,
  deltaX: number,
  minBasisPx: number,
): number {
  return Math.max(minBasisPx, startBasisPx - deltaX);
}
