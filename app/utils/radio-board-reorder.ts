/** True to insert after the target, false to insert before (dragging down/right vs up/left). */
export function reorderPlaceAfter(
  cardIds: readonly string[],
  draggedId: string,
  targetId: string,
): boolean | undefined {
  if (draggedId === targetId) {
    return undefined;
  }

  const from = cardIds.indexOf(draggedId);
  const to = cardIds.indexOf(targetId);

  if (from < 0 || to < 0) {
    return undefined;
  }

  return from < to;
}

export function reorderCardIds(
  cardIds: readonly string[],
  draggedId: string,
  targetId: string,
  placeAfter: boolean,
): string[] | undefined {
  if (draggedId === targetId) {
    return undefined;
  }

  const from = cardIds.indexOf(draggedId);
  const to = cardIds.indexOf(targetId);

  if (from < 0 || to < 0) {
    return undefined;
  }

  const next = [...cardIds];
  next.splice(from, 1);
  const insertAt = next.indexOf(targetId) + (placeAfter ? 1 : 0);
  next.splice(insertAt, 0, draggedId);
  return next;
}

export function moveCardIdInOrder(
  cardIds: readonly string[],
  cardId: string,
  direction: 'up' | 'down',
): string[] | undefined {
  const index = cardIds.indexOf(cardId);

  if (index < 0) {
    return undefined;
  }

  const targetIndex = direction === 'up' ? index - 1 : index + 1;

  if (targetIndex < 0 || targetIndex >= cardIds.length) {
    return undefined;
  }

  const next = [...cardIds];
  const [removed] = next.splice(index, 1);
  next.splice(targetIndex, 0, removed!);
  return next;
}
