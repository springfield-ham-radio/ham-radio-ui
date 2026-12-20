export type RadioBoardArrangement = 'columns' | 'grid';

export function hiddenIdSet(hiddenIds: readonly string[]): Set<string> {
  return new Set(hiddenIds);
}

export function isCardVisible(cardId: string, hiddenIds: readonly string[]): boolean {
  return !hiddenIdSet(hiddenIds).has(cardId);
}

export function visibleCardIds(cardIds: readonly string[], hiddenIds: readonly string[]): string[] {
  const hidden = hiddenIdSet(hiddenIds);
  return cardIds.filter((id) => !hidden.has(id));
}

export function visiblePaneCount(cardIds: readonly string[], hiddenIds: readonly string[]): number {
  return visibleCardIds(cardIds, hiddenIds).length;
}

export function pruneHiddenIds(hiddenIds: readonly string[], openCardIds: readonly string[]): string[] {
  const open = new Set(openCardIds);
  return hiddenIds.filter((id) => open.has(id));
}

/** `null` = not in solo-restore mode; `[]` = soloed from all-visible. */
export function pruneSoloRestoreIds(
  soloRestoreIds: readonly string[] | null | undefined,
  openCardIds: readonly string[],
): string[] | null {
  if (soloRestoreIds === null || soloRestoreIds === undefined) {
    return null;
  }

  return pruneHiddenIds(soloRestoreIds, openCardIds);
}

/** Keep at least one visible pane; prefer retaining focusedId when possible. */
export function reconcileHiddenIds(
  hiddenIds: readonly string[],
  cardIds: readonly string[],
  focusedId: string | undefined,
): string[] {
  const open = new Set(cardIds);
  let next = hiddenIds.filter((id) => open.has(id));

  if (cardIds.length === 0) {
    return [];
  }

  const visible = visibleCardIds(cardIds, next);

  if (visible.length > 0) {
    return next;
  }

  const restoreId =
    (focusedId && open.has(focusedId) ? focusedId : undefined) ?? cardIds[0]!;
  next = next.filter((id) => id !== restoreId);
  return next;
}

export function focusAfterVisibilityChange(
  focusedId: string | undefined,
  cardIds: readonly string[],
  hiddenIds: readonly string[],
): string | undefined {
  const open = new Set(cardIds);

  if (focusedId && open.has(focusedId) && isCardVisible(focusedId, hiddenIds)) {
    return focusedId;
  }

  return visibleCardIds(cardIds, hiddenIds)[0];
}

export function canHideCard(cardId: string, cardIds: readonly string[], hiddenIds: readonly string[]): boolean {
  if (!isCardVisible(cardId, hiddenIds)) {
    return false;
  }

  return visiblePaneCount(cardIds, hiddenIds) > 1;
}

export function toggleCardHidden(
  cardId: string,
  cardIds: readonly string[],
  hiddenIds: readonly string[],
): string[] {
  const hidden = hiddenIdSet(hiddenIds);

  if (hidden.has(cardId)) {
    return hiddenIds.filter((id) => id !== cardId);
  }

  if (!canHideCard(cardId, cardIds, hiddenIds)) {
    return [...hiddenIds];
  }

  return [...hiddenIds, cardId];
}

export function unhideCard(cardId: string, hiddenIds: readonly string[]): string[] {
  return hiddenIds.filter((id) => id !== cardId);
}

export function unhideCards(cardIdsToShow: readonly string[], hiddenIds: readonly string[]): string[] {
  const show = new Set(cardIdsToShow);
  return hiddenIds.filter((id) => !show.has(id));
}

export function hideAllExcept(
  cardId: string,
  cardIds: readonly string[],
  hiddenIds: readonly string[],
): string[] {
  const keep = new Set([cardId]);
  const nextHidden = cardIds.filter((id) => !keep.has(id));
  const soloVisible = visibleCardIds(cardIds, nextHidden);

  if (soloVisible.length === 0) {
    return hiddenIds;
  }

  return nextHidden;
}

/** Whether the board is soloed to exactly one visible pane. */
export function isSoloedToCard(
  cardId: string,
  cardIds: readonly string[],
  hiddenIds: readonly string[],
): boolean {
  const visible = visibleCardIds(cardIds, hiddenIds);
  return visible.length === 1 && visible[0] === cardId;
}

export interface SoloEyeToggleResult {
  hiddenIds: string[];
  soloRestoreIds: string[] | null;
}

/**
 * Option+click eye / Solo pane: solo to this card or restore prior hidden set on second solo click.
 */
export function soloEyeToggle(
  cardId: string,
  cardIds: readonly string[],
  hiddenIds: readonly string[],
  soloRestoreIds: readonly string[] | null | undefined,
): SoloEyeToggleResult {
  if (isSoloedToCard(cardId, cardIds, hiddenIds) && soloRestoreIds !== null && soloRestoreIds !== undefined) {
    const restoredHidden = pruneHiddenIds([...soloRestoreIds], cardIds);
    return { hiddenIds: restoredHidden, soloRestoreIds: null };
  }

  const previousHidden = [...hiddenIds];
  const nextHidden = hideAllExcept(cardId, cardIds, hiddenIds);
  return {
    hiddenIds: nextHidden,
    soloRestoreIds: previousHidden,
  };
}

export function migrateSplitToVisibility(
  cardIds: readonly string[],
  splitLeftId: string | undefined,
  splitRightId: string | undefined,
): string[] {
  const visible = new Set<string>();

  if (splitLeftId) {
    visible.add(splitLeftId);
  }

  if (splitRightId) {
    visible.add(splitRightId);
  }

  if (visible.size === 0 && cardIds.length > 0) {
    visible.add(cardIds[0]!);
  }

  return cardIds.filter((id) => !visible.has(id));
}
