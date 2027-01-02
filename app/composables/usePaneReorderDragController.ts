import { onScopeDispose } from 'vue';
import type { Ref } from 'vue';
import { isPaneReorderDrag, type RadioBoardDragState } from '~/utils/radio-board-pane-drag';
import { applyPaneReorderAtPoint } from '~/utils/radio-board-pane-reorder';

export function usePaneReorderDragController(options: {
  boardDrag: Ref<RadioBoardDragState>;
  onReorder: (draggedId: string, targetId: string, placeAfter: boolean) => void;
  resolveCardOrder: () => readonly string[];
  resolveRoot?: () => ParentNode | undefined;
}) {
  let captureElement: HTMLElement | undefined;
  let activePointerId: number | undefined;
  let listening = false;

  function onWindowPointerMove(event: PointerEvent): void {
    if (activePointerId !== event.pointerId) {
      return;
    }

    const drag = options.boardDrag.value;

    if (!isPaneReorderDrag(drag)) {
      return;
    }

    applyPaneReorderAtPoint(
      drag,
      event.clientX,
      event.clientY,
      (draggedId, targetId, placeAfter) => options.onReorder(draggedId, targetId, placeAfter),
      options.resolveRoot?.() ?? document,
      options.resolveCardOrder(),
    );
  }

  function detach(): void {
    if (!listening && activePointerId === undefined) {
      return;
    }

    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', finish);
    listening = false;

    if (
      captureElement &&
      activePointerId !== undefined &&
      captureElement.hasPointerCapture(activePointerId)
    ) {
      captureElement.releasePointerCapture(activePointerId);
    }

    captureElement = undefined;
    activePointerId = undefined;
    options.boardDrag.value = undefined;
  }

  function finish(event: PointerEvent): void {
    if (activePointerId !== undefined && event.pointerId !== activePointerId) {
      return;
    }

    detach();
  }

  function attach(): void {
    if (listening) {
      return;
    }

    listening = true;
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  function startPaneReorder(cardId: string, targetAttribute: string, event: PointerEvent): void {
    event.preventDefault();
    event.stopPropagation();

    detach();

    captureElement = event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined;
    activePointerId = event.pointerId;
    captureElement?.setPointerCapture(event.pointerId);

    options.boardDrag.value = {
      kind: 'pane-reorder',
      cardId,
      targetAttribute,
    };

    attach();
  }

  onScopeDispose(() => {
    detach();
  });

  return {
    startPaneReorder,
    cancelPaneReorder: detach,
  };
}
