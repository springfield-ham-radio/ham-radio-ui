export type RadioBoardDragKind = 'pane-reorder' | 'channel';

export interface RadioBoardPaneReorderDrag {
  kind: 'pane-reorder';
  cardId: string;
  targetAttribute: string;
  lastHoverId?: string;
}

export type RadioBoardDragState = RadioBoardPaneReorderDrag | { kind: 'channel' } | undefined;

export function isPaneReorderDrag(state: RadioBoardDragState): state is RadioBoardPaneReorderDrag {
  return state?.kind === 'pane-reorder';
}

/** True when the event target is an interactive control, excluding the drag-handle grip itself. */
export function pointerDownOnInteractiveControl(
  target: EventTarget | null,
  dragHandle?: EventTarget | null,
): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (dragHandle instanceof HTMLElement) {
    const onDragHandle = target === dragHandle || dragHandle.contains(target);

    if (onDragHandle && dragHandle.classList.contains('v4-sidebar-radio-grip')) {
      return false;
    }
  }

  if (target.closest('button, a, input, textarea, select, [role="button"], [contenteditable="true"]')) {
    return true;
  }

  return false;
}
