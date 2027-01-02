import {
  focusAfterVisibilityChange,
  isCardVisible,
  unhideCard,
  visibleCardIds,
} from '~/utils/radio-board-visibility';

export interface RadioBoardShortcutContext {
  cardIds: readonly string[];
  hiddenIds: readonly string[];
  focusedCardId?: string;
}

export type OpenRadioActivationPlan =
  | { kind: 'noop' }
  | {
      kind: 'activate';
      cardId: string;
      navigateToRadioPage: boolean;
      hiddenIds?: string[];
      focusedCardId: string;
      scrollIntoView: boolean;
    };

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

  const hiddenIds = isCardVisible(cardId, context.hiddenIds)
    ? undefined
    : unhideCard(cardId, context.hiddenIds);

  return {
    kind: 'activate',
    cardId,
    navigateToRadioPage: true,
    hiddenIds,
    focusedCardId: cardId,
    scrollIntoView: true,
  };
}

function activeCardIdInContext(context: RadioBoardShortcutContext): string | undefined {
  if (context.focusedCardId && isCardVisible(context.focusedCardId, context.hiddenIds)) {
    return context.focusedCardId;
  }

  return visibleCardIds(context.cardIds, context.hiddenIds)[0];
}

export function planOpenRadioCycle(
  context: RadioBoardShortcutContext,
  direction: 'next' | 'prev',
): OpenRadioActivationPlan {
  const visible = visibleCardIds(context.cardIds, context.hiddenIds);

  if (visible.length < 2) {
    return { kind: 'noop' };
  }

  const currentId = activeCardIdInContext(context);
  let currentIndex = currentId ? visible.indexOf(currentId) : -1;

  if (currentIndex < 0) {
    currentIndex = 0;
  }

  const delta = direction === 'next' ? 1 : -1;
  const nextIndex = (currentIndex + delta + visible.length) % visible.length;
  const cardId = visible[nextIndex]!;

  return {
    kind: 'activate',
    cardId,
    navigateToRadioPage: true,
    focusedCardId: cardId,
    scrollIntoView: true,
  };
}

export function focusedAfterShortcutActivate(
  context: RadioBoardShortcutContext,
  plan: OpenRadioActivationPlan,
): string | undefined {
  if (plan.kind === 'noop') {
    return context.focusedCardId;
  }

  const hidden = plan.hiddenIds ?? context.hiddenIds;
  return focusAfterVisibilityChange(plan.focusedCardId, context.cardIds, hidden);
}
