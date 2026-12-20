import { onScopeDispose } from 'vue';
import {
  channelDragModeFromEvent,
  channelDragMoveModifierPressed,
  channelNumbersForDrag,
  hitChannelDropTarget,
  rowInsertIndexFromPointer,
  type ChannelDragMode,
  type ChannelDropHover,
} from '~/utils/channel-drag';

export interface ChannelDragRow {
  channelNumber: number;
  baselineOnly: boolean;
}

export interface ChannelDragState {
  kind: 'channel';
  sourceCardId: string;
  channelNumbers: number[];
  mode: ChannelDragMode;
  pointerId: number;
  pointerX: number;
  pointerY: number;
  crossPane: boolean;
  hover?: ChannelDropHover;
  samePaneInsertIndex?: number;
}

export interface UseChannelDragOptions {
  cardId: () => string | undefined;
  macUi: () => boolean;
  channelFilterActive: () => boolean;
  visibleRegularNumbers: () => number[];
  selectedChannelNumbers: () => number[];
  getTableRoot: () => HTMLElement | null;
  horizontalColumnScroll: () => boolean;
  onSamePaneReorder: (channelNumbers: number[], insertIndex: number) => void | Promise<void>;
  onPointerRelease: (state: ChannelDragState) => void | Promise<void>;
}

export function useChannelDragState() {
  return useState<ChannelDragState | undefined>('radio-channel-drag', () => undefined);
}

export function useChannelDrag(options: UseChannelDragOptions) {
  const dragState = useChannelDragState();
  const boardDrag = useState('radio-board-drag', () => undefined);
  let captureElement: HTMLElement | undefined;
  let modifierListenersBound = false;
  let autoScrollFrame: number | undefined;
  const moveModifierSnapshot = { meta: false, shift: false };

  function applyModeFromSnapshot(): void {
    const drag = dragState.value;

    if (!drag || drag.kind !== 'channel') {
      return;
    }

    const nextMode: ChannelDragMode = channelDragMoveModifierPressed(options.macUi(), {
      metaKey: moveModifierSnapshot.meta,
      shiftKey: moveModifierSnapshot.shift,
    })
      ? 'move'
      : 'copy';

    if (drag.mode !== nextMode) {
      dragState.value = { ...drag, mode: nextMode };
    }
  }

  function onWindowKeyDown(event: KeyboardEvent): void {
    moveModifierSnapshot.meta = event.metaKey;
    moveModifierSnapshot.shift = event.shiftKey;
    applyModeFromSnapshot();
  }

  function onWindowKeyUp(event: KeyboardEvent): void {
    moveModifierSnapshot.meta = event.metaKey;
    moveModifierSnapshot.shift = event.shiftKey;
    applyModeFromSnapshot();
  }

  function bindModifierListeners(): void {
    if (modifierListenersBound || typeof window === 'undefined') {
      return;
    }

    modifierListenersBound = true;
    window.addEventListener('keydown', onWindowKeyDown, true);
    window.addEventListener('keyup', onWindowKeyUp, true);
  }

  function unbindModifierListeners(): void {
    if (!modifierListenersBound || typeof window === 'undefined') {
      return;
    }

    modifierListenersBound = false;
    window.removeEventListener('keydown', onWindowKeyDown, true);
    window.removeEventListener('keyup', onWindowKeyUp, true);
  }

  function stopAutoScroll(): void {
    if (autoScrollFrame !== undefined) {
      cancelAnimationFrame(autoScrollFrame);
      autoScrollFrame = undefined;
    }
  }

  function autoScrollColumns(clientX: number): void {
    if (!options.horizontalColumnScroll()) {
      return;
    }

    const host = document.querySelector<HTMLElement>('.v4-radio-board-columns');

    if (!host) {
      return;
    }

    const rect = host.getBoundingClientRect();
    const edge = 48;
    const maxStep = 18;

    if (clientX < rect.left + edge) {
      host.scrollLeft -= maxStep;
    } else if (clientX > rect.right - edge) {
      host.scrollLeft += maxStep;
    }
  }

  function tickAutoScroll(): void {
    const drag = dragState.value;

    if (!drag || drag.kind !== 'channel') {
      stopAutoScroll();
      return;
    }

    autoScrollColumns(drag.pointerX);
    autoScrollFrame = requestAnimationFrame(tickAutoScroll);
  }

  function onPointerMove(event: PointerEvent): void {
    const drag = dragState.value;

    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    const mode = channelDragModeFromEvent(options.macUi(), event);
    const hit = hitChannelDropTarget(event.clientX, event.clientY);
    const cardId = options.cardId();
    const crossPane = Boolean(hit.cardId && cardId && hit.cardId !== cardId);
    const root = options.getTableRoot();
    const tbody = root?.querySelector<HTMLElement>('tbody.channel-table-tbody') ?? null;

    dragState.value = {
      ...drag,
      mode,
      pointerX: event.clientX,
      pointerY: event.clientY,
      crossPane,
      samePaneInsertIndex:
        !crossPane && tbody ? rowInsertIndexFromPointer(tbody, event.clientY) : undefined,
      hover:
        hit.cardId && hit.insert
          ? {
              targetCardId: hit.cardId,
              insert: hit.insert,
              clientX: event.clientX,
              clientY: event.clientY,
            }
          : undefined,
    };

    if (autoScrollFrame === undefined) {
      autoScrollFrame = requestAnimationFrame(tickAutoScroll);
    }
  }

  async function finishPointer(event: PointerEvent): Promise<void> {
    const drag = dragState.value;

    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    stopAutoScroll();
    unbindModifierListeners();
    detachWindowPointerListeners();

    if (captureElement?.hasPointerCapture(event.pointerId)) {
      captureElement.releasePointerCapture(event.pointerId);
    }

    captureElement = undefined;
    boardDrag.value = undefined;
    dragState.value = undefined;

    if (!drag.crossPane) {
      if (drag.samePaneInsertIndex !== undefined) {
        await options.onSamePaneReorder(drag.channelNumbers, drag.samePaneInsertIndex);
      }

      return;
    }

    await options.onPointerRelease(drag);
  }

  function detachWindowPointerListeners(): void {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', finishPointer);
    window.removeEventListener('pointercancel', finishPointer);
  }

  function attachWindowPointerListeners(): void {
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishPointer);
    window.addEventListener('pointercancel', finishPointer);
  }

  function onDragHandlePointerDown(event: PointerEvent, row: ChannelDragRow): void {
    if (options.channelFilterActive() || row.baselineOnly) {
      return;
    }

    if (boardDrag.value?.kind === 'pane-reorder') {
      return;
    }

    const cardId = options.cardId();

    if (!cardId) {
      return;
    }

    const channelNumbers = channelNumbersForDrag(
      row.channelNumber,
      options.selectedChannelNumbers(),
      options.visibleRegularNumbers(),
    );

    if (channelNumbers.length === 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    captureElement = event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined;
    captureElement?.setPointerCapture(event.pointerId);

    boardDrag.value = { kind: 'channel' };
    moveModifierSnapshot.meta = event.metaKey;
    moveModifierSnapshot.shift = event.shiftKey;

    dragState.value = {
      kind: 'channel',
      sourceCardId: cardId,
      channelNumbers,
      mode: channelDragModeFromEvent(options.macUi(), event),
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      crossPane: false,
    };

    bindModifierListeners();
    attachWindowPointerListeners();

    if (autoScrollFrame === undefined) {
      autoScrollFrame = requestAnimationFrame(tickAutoScroll);
    }
  }

  onScopeDispose(() => {
    detachWindowPointerListeners();
    unbindModifierListeners();
    stopAutoScroll();
  });

  return {
    dragState,
    onDragHandlePointerDown,
  };
}
