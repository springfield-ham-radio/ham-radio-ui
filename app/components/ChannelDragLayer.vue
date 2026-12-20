<script setup lang="ts">
import { channelDragGhostHint } from '~/utils/channel-drag';
import { useChannelDragState } from '~/composables/useChannelDrag';
import { runtimePlatform } from '~/utils/runtime-platform';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

const dragState = useChannelDragState();

const macUi = computed(
  () => runtimePlatform() === 'macos' || (!isTauriRuntime() && navigator.platform.includes('Mac')),
);

const visible = computed(() => dragState.value?.kind === 'channel' && dragState.value.crossPane);
const count = computed(() => dragState.value?.channelNumbers.length ?? 0);
const mode = computed(() => dragState.value?.mode ?? 'copy');
const position = computed(() => {
  const drag = dragState.value;

  if (!drag) {
    return { left: '0px', top: '0px' };
  }

  const x = drag.hover?.clientX ?? drag.pointerX;
  const y = drag.hover?.clientY ?? drag.pointerY;

  return {
    left: `${x + 14}px`,
    top: `${y + 18}px`,
  };
});

const pillLabel = computed(() => (mode.value === 'move' ? '→ Move' : '+ Copy'));
const pillClass = computed(() =>
  mode.value === 'move' ? 'v4-channel-drag-ghost-move' : 'v4-channel-drag-ghost-copy',
);
const hint = computed(() => channelDragGhostHint(macUi.value, mode.value));
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="v4-channel-drag-ghost pointer-events-none fixed z-[200]"
      :style="position"
      aria-hidden="true"
    >
      <div class="v4-channel-drag-ghost-pill" :class="pillClass">
        <span class="font-bold">{{ pillLabel }}</span>
        <span class="tabular-nums">{{ count }}</span>
      </div>
      <p class="v4-channel-drag-ghost-hint mt-1 text-[11px] font-semibold">
        {{ hint }}
      </p>
    </div>
  </Teleport>
</template>
