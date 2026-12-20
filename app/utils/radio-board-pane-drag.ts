export type RadioBoardDragKind = 'pane-reorder' | 'channel';

export interface RadioBoardPaneReorderDrag {
  kind: 'pane-reorder';
  cardId: string;
}

export type RadioBoardDragState = RadioBoardPaneReorderDrag | { kind: 'channel' } | undefined;

export function isPaneReorderDrag(state: RadioBoardDragState): state is RadioBoardPaneReorderDrag {
  return state?.kind === 'pane-reorder';
}

export function pointerDownOnInteractiveControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (target.closest('button, a, input, textarea, select, [role="button"], [contenteditable="true"]')) {
    return true;
  }

  return false;
}