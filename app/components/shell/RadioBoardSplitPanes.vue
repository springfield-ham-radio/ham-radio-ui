<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useElementSize } from '@vueuse/core';
import {
  SPLIT_CANVAS_PADDING,
  SPLIT_GUTTER_PX,
  SPLIT_RATIO_RESET_PERCENT,
  SPLIT_RESIZE_SEPARATOR_LABEL,
  clampSplitRatioPercent,
  splitInnerWidth,
  splitLeftPaneWidthPx,
  splitRatioAfterKeyboard,
  splitRatioFromPointerX,
  splitRatioPercentBounds,
  type SplitResizeKey,
} from '~/utils/radio-board-split-resize';

defineProps<{
  leftFocused: boolean;
  rightFocused: boolean;
  leftLabel?: string;
  rightLabel?: string;
}>();

const emit = defineEmits<{
  focusLeft: [];
  focusRight: [];
}>();

const root = ref<HTMLElement | null>(null);
const { width: containerWidth } = useElementSize(root);

const leftPercent = ref(SPLIT_RATIO_RESET_PERCENT);
const handleActive = ref(false);
const dragContext = shallowRef<{ startX: number; startPercent: number } | null>(null);

const innerWidth = computed(() => splitInnerWidth(containerWidth.value));
const bounds = computed(() => splitRatioPercentBounds(innerWidth.value));

const leftPaneWidth = computed(() => {
  if (innerWidth.value <= 0) {
    return undefined;
  }

  return `${splitLeftPaneWidthPx(innerWidth.value, leftPercent.value)}px`;
});

watch(innerWidth, (next) => {
  leftPercent.value = clampSplitRatioPercent(leftPercent.value, next);
});

function onHandlePointerDown(event: PointerEvent): void {
  if (event.button !== 0) {
    return;
  }

  handleActive.value = true;
  dragContext.value = { startX: event.clientX, startPercent: leftPercent.value };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  updateRatioFromPointer(event);
  event.preventDefault();
}

function updateRatioFromPointer(event: PointerEvent): void {
  const row = root.value?.querySelector<HTMLElement>('[data-v4-split-row]');

  if (!row) {
    return;
  }

  const rect = row.getBoundingClientRect();
  leftPercent.value = splitRatioFromPointerX(innerWidth.value, event.clientX - rect.left);
}

function onHandlePointerMove(event: PointerEvent): void {
  if (!dragContext.value) {
    return;
  }

  updateRatioFromPointer(event);
}

function endDrag(event: PointerEvent): void {
  if (dragContext.value) {
    dragContext.value = null;
    handleActive.value = false;

    try {
      (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
  }
}

function onHandleDoubleClick(): void {
  leftPercent.value = SPLIT_RATIO_RESET_PERCENT;
}

function onHandleKeyDown(event: KeyboardEvent): void {
  const key = event.key as SplitResizeKey;

  if (
    key !== 'ArrowLeft' &&
    key !== 'ArrowRight' &&
    key !== 'Home' &&
    key !== 'End' &&
    key !== 'Enter'
  ) {
    return;
  }

  event.preventDefault();
  leftPercent.value = splitRatioAfterKeyboard(
    leftPercent.value,
    key,
    innerWidth.value,
    event.shiftKey,
  );
}
</script>

<template>
  <div
    ref="root"
    class="v4-split-canvas flex min-h-0 min-w-0 flex-1 flex-col"
    :style="{
      padding: `${SPLIT_CANVAS_PADDING.top}px ${SPLIT_CANVAS_PADDING.right}px ${SPLIT_CANVAS_PADDING.bottom}px ${SPLIT_CANVAS_PADDING.left}px`,
    }"
  >
    <div
      data-v4-split-row
      class="flex min-h-0 min-w-0 flex-1 items-stretch"
      :style="{ columnGap: `${SPLIT_GUTTER_PX}px` }"
    >
      <section
        class="v4-split-pane v4-no-drag flex min-h-0 min-w-0 flex-col overflow-hidden"
        :class="leftFocused ? 'v4-split-pane-focused' : 'v4-split-pane-unfocused'"
        :style="leftPaneWidth ? { width: leftPaneWidth, flexShrink: 0 } : { flex: '1 1 0' }"
        :aria-label="leftLabel ?? 'Left pane'"
        @pointerdown="emit('focusLeft')"
      >
        <slot name="left" />
      </section>

      <div
        role="separator"
        aria-orientation="vertical"
        tabindex="0"
        :aria-label="SPLIT_RESIZE_SEPARATOR_LABEL"
        :aria-valuenow="leftPercent"
        :aria-valuemin="bounds.min"
        :aria-valuemax="bounds.max"
        class="v4-split-resize-handle v4-focus-ring v4-no-drag shrink-0"
        :class="{ 'v4-split-resize-handle-active': handleActive }"
        :style="{ width: `${SPLIT_GUTTER_PX}px` }"
        @pointerdown="onHandlePointerDown"
        @pointermove="onHandlePointerMove"
        @pointerup="endDrag"
        @pointercancel="endDrag"
        @dblclick="onHandleDoubleClick"
        @keydown="onHandleKeyDown"
      >
        <span class="v4-split-resize-pill" aria-hidden="true" />
      </div>

      <section
        class="v4-split-pane v4-no-drag flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        :class="rightFocused ? 'v4-split-pane-focused' : 'v4-split-pane-unfocused'"
        :aria-label="rightLabel ?? 'Right pane'"
        @pointerdown="emit('focusRight')"
      >
        <slot name="right" />
      </section>
    </div>
  </div>
</template>