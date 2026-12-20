export const COLUMN_RESIZE_STEP_PX = 24;
export const COLUMN_RESIZE_SHIFT_STEP_PX = 80;

export type ColumnResizeKey = 'ArrowLeft' | 'ArrowRight';

export function columnFlexBasisAfterKeyboard(
  currentBasisPx: number,
  key: ColumnResizeKey,
  shiftKey: boolean,
  minBasisPx: number,
): number {
  const delta = shiftKey ? COLUMN_RESIZE_SHIFT_STEP_PX : COLUMN_RESIZE_STEP_PX;
  const next = key === 'ArrowLeft' ? currentBasisPx - delta : currentBasisPx + delta;
  return Math.max(minBasisPx, next);
}

export function columnFlexBasisAfterPointerDelta(
  startBasisPx: number,
  deltaX: number,
  minBasisPx: number,
): number {
  return Math.max(minBasisPx, startBasisPx + deltaX);
}
