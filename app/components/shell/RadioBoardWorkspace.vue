<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import { buildCardConnectionStatus, useCardConnectionLookup } from '~/composables/useCardConnectionLookup';
import type { SavedRadio } from '~/utils/saved-radios';
import {
  columnFlexBasisAfterKeyboard,
  columnFlexBasisAfterPointerDelta,
  type ColumnResizeKey,
} from '~/utils/radio-board-columns-resize';
import { isPaneReorderDrag } from '~/utils/radio-board-pane-drag';
import type { RadioBoardDragState } from '~/utils/radio-board-pane-drag';
import { applyPaneReorderAtPoint, PANE_REORDER_ID_ATTR } from '~/utils/radio-board-pane-reorder';
import {
  WORKSPACE_PANE_MIN_WIDTH_PX,
  gridUsesThreeColumns,
  workspaceSurfaceClass,
} from '~/utils/radio-board-workspace';
import { openRadioPopoutWindow } from '~/utils/radio-popout-window';

const props = defineProps<{
  isPopout: boolean;
  popoutCardId?: string;
}>();

const emit = defineEmits<{
  close: [cardId: string];
  hide: [cardId: string];
  solo: [cardId: string];
  saveRadio: [cardId: string];
}>();

const {
  cards,
  arrangement,
  focusedCardId,
  visibleCount,
  focusCard,
  reorderCards,
  scrollCardIntoViewId,
  clearScrollIntoViewRequest,
  isVisible,
} = useRadioBoard();
const { radios } = useSavedRadios();
const cardConnectionLookup = useCardConnectionLookup();

const workspaceEl = useTemplateRef<HTMLElement>('workspaceEl');
const { width: workspaceWidth } = useElementSize(workspaceEl);

const boardDrag = useState<RadioBoardDragState>('radio-board-drag', () => undefined);
const columnBasisById = useState<Record<string, number>>('radio-board-column-basis', () => ({}));

const columnResize = useState<
  | {
      cardId: string;
      pointerId: number;
      startX: number;
      startBasis: number;
    }
  | undefined
>('radio-board-column-resize', () => undefined);

const multiPaneChrome = computed(() => visibleCount.value >= 2 && !props.isPopout);

const gridWide = computed(() =>
  gridUsesThreeColumns(visibleCount.value, workspaceWidth.value),
);

const surfaceClass = computed(() =>
  workspaceSurfaceClass(arrangement.value, visibleCount.value, gridWide.value),
);

function radioForCard(card: (typeof cards.value)[number]): SavedRadio | undefined {
  if (card.guest) {
    return {
      id: card.id,
      name: card.guest.name,
      manufacturer: card.guest.manufacturer,
      model: card.guest.model,
      serialPort: card.guest.serialPort,
      createdAt: 0,
      updatedAt: 0,
      ...(card.guest.baudRate !== undefined ? { baudRate: card.guest.baudRate } : {}),
    };
  }

  return radios.value.find((entry) => entry.id === card.savedRadioId);
}

function paneShown(cardId: string): boolean {
  if (props.isPopout) {
    return cardId === props.popoutCardId;
  }

  return isVisible(cardId);
}

function isFirstVisiblePane(cardId: string): boolean {
  const first = cards.value.find((card) => paneShown(card.id));
  return first?.id === cardId;
}

function showColumnSeparatorBefore(cardId: string): boolean {
  return arrangement.value === 'columns' && visibleCount.value >= 2 && !isFirstVisiblePane(cardId) && paneShown(cardId);
}

function paneWrapperStyle(cardId: string): Record<string, string> | undefined {
  if (arrangement.value !== 'columns' || !paneShown(cardId)) {
    return undefined;
  }

  const basis = columnBasisById.value[cardId] ?? WORKSPACE_PANE_MIN_WIDTH_PX;
  return {
    flex: `1 1 ${basis}px`,
    minWidth: `${WORKSPACE_PANE_MIN_WIDTH_PX}px`,
  };
}

function separatorKeyHandler(cardId: string, event: KeyboardEvent): void {
  const key = event.key;

  if (key !== 'ArrowLeft' && key !== 'ArrowRight') {
    return;
  }

  event.preventDefault();
  const current = columnBasisById.value[cardId] ?? WORKSPACE_PANE_MIN_WIDTH_PX;
  const next = columnFlexBasisAfterKeyboard(current, key as ColumnResizeKey, event.shiftKey, WORKSPACE_PANE_MIN_WIDTH_PX);
  columnBasisById.value = { ...columnBasisById.value, [cardId]: next };
}


function onHeaderReorderPointerDown(cardId: string): void {
  boardDrag.value = {
    kind: 'pane-reorder',
    cardId,
    targetAttribute: PANE_REORDER_ID_ATTR,
  };
}

function onHeaderReorderPointerMove(cardId: string, event: PointerEvent): void {
  const drag = boardDrag.value;

  if (!isPaneReorderDrag(drag) || drag.cardId !== cardId) {
    return;
  }

  applyPaneReorderAtPoint(
    drag,
    event.clientX,
    event.clientY,
    (draggedId, targetId) => reorderCards(draggedId, targetId, true),
    workspaceEl.value ?? document,
  );
}

function onHeaderReorderPointerUp(cardId: string): void {
  if (!isPaneReorderDrag(boardDrag.value) || boardDrag.value.cardId !== cardId) {
    return;
  }

  boardDrag.value = undefined;
}

function onSeparatorPointerDown(cardId: string, event: PointerEvent): void {
  event.preventDefault();
  const startBasis = columnBasisById.value[cardId] ?? WORKSPACE_PANE_MIN_WIDTH_PX;
  columnResize.value = {
    cardId,
    pointerId: event.pointerId,
    startX: event.clientX,
    startBasis,
  };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function onSeparatorPointerMove(cardId: string, event: PointerEvent): void {
  const resize = columnResize.value;

  if (!resize || resize.cardId !== cardId || resize.pointerId !== event.pointerId) {
    return;
  }

  const next = columnFlexBasisAfterPointerDelta(
    resize.startBasis,
    event.clientX - resize.startX,
    WORKSPACE_PANE_MIN_WIDTH_PX,
  );
  columnBasisById.value = { ...columnBasisById.value, [cardId]: next };
}

function endColumnResize(event: PointerEvent): void {
  const resize = columnResize.value;

  if (!resize || resize.pointerId !== event.pointerId) {
    return;
  }

  columnResize.value = undefined;

  if (event.currentTarget instanceof HTMLElement && event.currentTarget.hasPointerCapture(event.pointerId)) {
    event.currentTarget.releasePointerCapture(event.pointerId);
  }
}

watch(scrollCardIntoViewId, (id) => {
  if (!id || !workspaceEl.value) {
    return;
  }

  const pane = workspaceEl.value.querySelector(`[data-radio-board-pane="${id}"]`);

  if (pane instanceof HTMLElement) {
    pane.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  clearScrollIntoViewRequest();
});

const paneChrome = computed(() => !props.isPopout);
</script>

<template>
  <div ref="workspaceEl" class="v4-radio-board-workspace-host min-h-0 min-w-0 flex-1 overflow-hidden">
    <div :class="surfaceClass">
      <template v-for="card in cards" :key="card.id">
        <div
          v-show="paneShown(card.id)"
          :data-radio-board-pane="card.id"
          :data-pane-reorder-id="card.id"
          class="v4-radio-board-pane-cell min-h-0 min-w-0"
          :class="[
            multiPaneChrome && focusedCardId === card.id ? 'v4-radio-board-pane-cell-focused' : 'v4-radio-board-pane-cell-rest',
          ]"
          :style="paneWrapperStyle(card.id)"
        >
          <div
            v-show="showColumnSeparatorBefore(card.id)"
            :key="`sep-${card.id}`"
            role="separator"
            aria-orientation="vertical"
            tabindex="0"
            class="v4-radio-board-column-separator"
            :aria-label="`Resize ${radioForCard(card)?.name ?? 'pane'}`"
            @keydown="separatorKeyHandler(card.id, $event)"
            @pointerdown="onSeparatorPointerDown(card.id, $event)"
            @pointermove="onSeparatorPointerMove(card.id, $event)"
            @pointerup="endColumnResize"
            @pointercancel="endColumnResize"
          />
          <RadioCard
            v-if="radioForCard(card)"
            :key="`card-${card.id}`"
            :radio="radioForCard(card)!"
            :guest="card.guest !== undefined"
            :focused="focusedCardId === card.id"
            :fill="true"
            embedded
            :is-popout="isPopout"
            :workspace-pane="paneChrome"
            :multi-pane-focus="multiPaneChrome && focusedCardId === card.id"
            :connection="buildCardConnectionStatus(card.id, cardConnectionLookup)"
            @focus="focusCard(card.id)"
            @close="emit('close', card.id)"
            @hide="emit('hide', card.id)"
            @solo="emit('solo', card.id)"
            @save-radio="emit('saveRadio', card.id)"
            @popout="void openRadioPopoutWindow(card.id, radioForCard(card)!.name)"
            @header-reorder-pointerdown="onHeaderReorderPointerDown(card.id)"
            @header-reorder-pointermove="onHeaderReorderPointerMove(card.id, $event)"
            @header-reorder-pointerup="onHeaderReorderPointerUp(card.id)"
          />
        </div>
      </template>
    </div>
  </div>
</template>
