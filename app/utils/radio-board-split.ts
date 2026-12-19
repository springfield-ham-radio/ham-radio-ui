import type { RadioBoardLayout } from '~/utils/radio-board';

export type SplitPaneSide = 'left' | 'right';

export interface SplitPaneAssignment {
  leftId?: string;
  rightId?: string;
  focus: SplitPaneSide;
}

export function migrateRadioBoardLayout(raw: unknown): RadioBoardLayout {
  if (raw === 'split' || raw === 'tile') {
    return 'split';
  }

  return 'single';
}

export function layoutUsesSplit(layout: RadioBoardLayout): boolean {
  return layout === 'split';
}

export function splitPaneLabel(side: SplitPaneSide): string {
  return side === 'left' ? 'Left pane' : 'Right pane';
}

export function cardIdInSplitPane(
  cardId: string,
  assignment: SplitPaneAssignment,
): SplitPaneSide | undefined {
  if (assignment.leftId === cardId) {
    return 'left';
  }

  if (assignment.rightId === cardId) {
    return 'right';
  }

  return undefined;
}

/**
 * Cards visible in split layout (left then right, skipping empty slots).
 */
export function splitVisibleCardIds(assignment: SplitPaneAssignment): string[] {
  const ids: string[] = [];

  if (assignment.leftId) {
    ids.push(assignment.leftId);
  }

  if (assignment.rightId && assignment.rightId !== assignment.leftId) {
    ids.push(assignment.rightId);
  }

  return ids;
}

export function reconcileSplitAssignment(
  assignment: SplitPaneAssignment,
  openCardIds: readonly string[],
): SplitPaneAssignment {
  const open = new Set(openCardIds);
  let leftId = assignment.leftId && open.has(assignment.leftId) ? assignment.leftId : undefined;
  let rightId = assignment.rightId && open.has(assignment.rightId) ? assignment.rightId : undefined;
  const focus = assignment.focus;

  if (!leftId && !rightId && openCardIds.length > 0) {
    leftId = openCardIds[0];
    rightId = openCardIds[1];
  }

  if (leftId && !rightId && openCardIds.length > 1) {
    rightId = openCardIds.find((id) => id !== leftId);
  }

  if (!leftId && rightId) {
    leftId = rightId;
    rightId = undefined;
  }

  if (leftId === rightId) {
    rightId = undefined;
  }

  let nextFocus = focus;

  if (focus === 'left' && !leftId && rightId) {
    nextFocus = 'right';
  }

  if (focus === 'right' && !rightId && leftId) {
    nextFocus = 'left';
  }

  return { leftId, rightId, focus: nextFocus };
}

export function assignCardToFocusedPane(
  assignment: SplitPaneAssignment,
  cardId: string,
): SplitPaneAssignment {
  const focus = assignment.focus;

  if (focus === 'right') {
    if (assignment.leftId === cardId) {
      return { ...assignment, leftId: undefined, rightId: cardId };
    }

    return { ...assignment, rightId: cardId };
  }

  if (assignment.rightId === cardId) {
    return { ...assignment, rightId: undefined, leftId: cardId };
  }

  return { ...assignment, leftId: cardId };
}

export function clearPane(
  assignment: SplitPaneAssignment,
  side: SplitPaneSide,
): SplitPaneAssignment {
  if (side === 'left') {
    return { ...assignment, leftId: undefined, focus: assignment.rightId ? 'right' : 'left' };
  }

  return { ...assignment, rightId: undefined, focus: 'left' };
}

export function initialSplitFromFocused(focusedId: string | undefined, openCardIds: readonly string[]): SplitPaneAssignment {
  const leftId = focusedId ?? openCardIds[0];
  const rightId = openCardIds.find((id) => id !== leftId);

  return {
    leftId,
    rightId,
    focus: 'left',
  };
}