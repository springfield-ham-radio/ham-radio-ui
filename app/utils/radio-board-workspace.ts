import type { RadioBoardArrangement } from '~/utils/radio-board-visibility';

export const WORKSPACE_PANE_MIN_WIDTH_PX = 460;
export const WORKSPACE_PANE_MIN_ROW_HEIGHT_PX = 360;
export const WORKSPACE_GUTTER_PX = 12;
export const WORKSPACE_GRID_THREE_COL_MIN_PX = 1440;

export function gridUsesThreeColumns(visiblePaneCount: number, containerWidthPx: number): boolean {
  return visiblePaneCount >= 5 && containerWidthPx >= WORKSPACE_GRID_THREE_COL_MIN_PX;
}

export function gridColumnCount(visiblePaneCount: number, containerWidthPx: number): 2 | 3 {
  return gridUsesThreeColumns(visiblePaneCount, containerWidthPx) ? 3 : 2;
}

export function arrangementToggleDisabledGrid(visiblePaneCount: number): boolean {
  return visiblePaneCount < 3;
}

/** Horizontally scrollable column layout (Columns mode, or Grid with fewer than 3 panes). */
export function workspaceUsesHorizontalColumnScroll(
  arrangement: RadioBoardArrangement,
  visiblePaneCount: number,
): boolean {
  return !(arrangement === 'grid' && visiblePaneCount >= 3);
}

export function workspaceSurfaceClass(
  arrangement: RadioBoardArrangement,
  visiblePaneCount: number,
  manyGridColumns: boolean,
): string[] {
  const classes = ['v4-radio-board-surface'];

  if (arrangement === 'grid' && visiblePaneCount >= 3) {
    classes.push('v4-radio-board-grid');

    if (visiblePaneCount >= 5 && manyGridColumns) {
      classes.push('v4-radio-board-grid-wide');
    }
  } else {
    classes.push('v4-radio-board-columns');
  }

  return classes;
}
