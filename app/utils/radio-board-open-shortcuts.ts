import {
  assignCardToFocusedPane,
  cardIdInSplitPane,
  layoutUsesSplit,
  type SplitPaneAssignment,
  type SplitPaneSide,
} from '~/utils/radio-board-split';
import type { RadioBoardLayout } from '~/utils/radio-board';

export interface RadioBoardShortcutContext {
  cardIds: readonly string[];
  layout: RadioBoardLayout;
  split: SplitPaneAssignment;
  focusedCardId?: string;
}

export type OpenRadioActivationPlan =
  | { kind: 'noop' }
  | {
      kind: 'activate';
      cardId: string;
      navigateToRadioPage: boolean;
      focusSplitPane?: SplitPaneSide;
      splitAssignment?: SplitPaneAssignment;
    };

function activeCardIdInContext(context: RadioBoardShortcutContext): string | undefined {
  if (layoutUsesSplit(context.layout)) {
    const paneId = context.split.focus === 'left' ? context.split.leftId : context.split.rightId;
    return paneId ?? context.focusedCardId ?? context.cardIds[0];
  }

  return context.focusedCardId ?? context.cardIds[0];
}

export function planOpenRadioBySidebarIndex(
  context: RadioBoardShortcutContext,
  oneBasedIndex: number,
): OpenRadioActivationPlan {
  if (!Number.isInteger(oneBasedIndex) || oneBasedIndex < 1 || oneBasedIndex > 9) {
    return { kind: 'noop' };
  }

  const cardId = context.cardIds[oneBasedIndex - 1];

  if (!cardId) {
    return { kind: 'noop' };
  }

  const base = { kind: 'activate' as const, cardId, navigateToRadioPage: true };

  if (!layoutUsesSplit(context.layout)) {
    return base;
  }

  const pane = cardIdInSplitPane(cardId, context.split);

  if (pane) {
    return { ...base, focusSplitPane: pane };
  }

  return {
    ...base,
    splitAssignment: assignCardToFocusedPane(context.split, cardId),
  };
}

export function planOpenRadioCycle(
  context: RadioBoardShortcutContext,
  direction: 'next' | 'prev',
): OpenRadioActivationPlan {
  const { cardIds } = context;

  if (cardIds.length < 2) {
    return { kind: 'noop' };
  }

  const currentId = activeCardIdInContext(context);
  let currentIndex = currentId ? cardIds.indexOf(currentId) : -1;

  if (currentIndex < 0) {
    currentIndex = 0;
  }

  const delta = direction === 'next' ? 1 : -1;
  const nextIndex = (currentIndex + delta + cardIds.length) % cardIds.length;

  return planOpenRadioBySidebarIndex(context, nextIndex + 1);
}
