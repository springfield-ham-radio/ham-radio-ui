<script setup lang="ts">
import type { ChannelDropPaneFeedback } from '~/utils/channel-drag-feedback';

const props = withDefaults(
  defineProps<{
    feedback: ChannelDropPaneFeedback;
    insertLineTopPx?: number | null;
    appendBoxTopPx?: number | null;
    showScrimLayer?: boolean;
    showIndicatorLayers?: boolean;
  }>(),
  {
    showScrimLayer: true,
    showIndicatorLayers: true,
  },
);
</script>

<template>
  <div
    v-if="showScrimLayer && feedback.kind === 'unavailable'"
    class="v4-channel-drop-scrim pointer-events-none absolute inset-0 z-30 flex cursor-not-allowed items-center justify-center rounded-lg"
    aria-live="polite"
  >
    <span class="v4-channel-drop-scrim-pill">{{ feedback.scrimText }}</span>
  </div>
  <div
    v-else-if="showIndicatorLayers && feedback.kind === 'insert-line' && insertLineTopPx !== null && insertLineTopPx !== undefined"
    class="v4-channel-drop-insert pointer-events-none absolute inset-x-0 z-20"
    :class="feedback.mode === 'move' ? 'v4-channel-drop-insert-move' : 'v4-channel-drop-insert-copy'"
    :style="{ top: `${insertLineTopPx}px` }"
    aria-hidden="true"
  >
    <span class="v4-channel-drop-insert-dot" />
    <span class="v4-channel-drop-insert-line" />
    <span class="v4-channel-drop-insert-tag">{{ feedback.insertTag }}</span>
  </div>
  <div
    v-else-if="showIndicatorLayers && feedback.kind === 'append-box' && appendBoxTopPx !== null && appendBoxTopPx !== undefined"
    class="v4-channel-drop-append pointer-events-none absolute inset-x-2 z-20 flex items-center justify-center rounded-lg border border-dashed px-3 py-2 text-xs font-semibold"
    :class="feedback.mode === 'move' ? 'v4-channel-drop-append-move' : 'v4-channel-drop-append-copy'"
    :style="{ top: `${appendBoxTopPx}px` }"
    aria-hidden="true"
  >
    {{ feedback.appendLabel }}
  </div>
</template>
