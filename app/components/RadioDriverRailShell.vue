<script setup lang="ts">
import { useDriverRailWidth } from '~/composables/useDriverRailWidth';

defineProps<{
  testId?: string;
}>();

const { width, startResize } = useDriverRailWidth();
</script>

<template>
  <aside
    class="v4-driver-rail relative flex min-h-0 shrink-0 flex-col border-e border-default"
    :style="{ width: `${width}px` }"
    :data-test="testId"
  >
    <div class="flex min-h-0 flex-1 flex-col px-3 pt-3.5">
      <slot />
    </div>
    <button
      type="button"
      class="v4-driver-rail-handle"
      aria-label="Resize driver rail"
      @pointerdown.prevent="startResize"
    />
  </aside>
</template>