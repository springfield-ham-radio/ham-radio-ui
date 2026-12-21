<script setup lang="ts">
const emit = defineEmits<{
  zoomIn: [];
  zoomOut: [];
  fit: [];
  centerHome: [];
}>();

defineProps<{
  homeDisabled?: boolean;
}>();
</script>

<template>
  <div
    class="v4-map-control-rail pointer-events-auto absolute end-3 top-1/2 z-10 -translate-y-1/2"
    role="toolbar"
    aria-label="Map controls"
  >
    <UTooltip text="Zoom in">
      <button type="button" class="v4-map-control-rail__btn" aria-label="Zoom in" @click="emit('zoomIn')">
        <UIcon name="i-lucide-plus" class="size-4" />
      </button>
    </UTooltip>
    <UTooltip text="Zoom out">
      <button type="button" class="v4-map-control-rail__btn" aria-label="Zoom out" @click="emit('zoomOut')">
        <UIcon name="i-lucide-minus" class="size-4" />
      </button>
    </UTooltip>
    <UTooltip text="Fit to data">
      <button type="button" class="v4-map-control-rail__btn" aria-label="Fit map to data" @click="emit('fit')">
        <UIcon name="i-lucide-scan" class="size-4" />
      </button>
    </UTooltip>
    <UTooltip text="Center on Home">
      <button
        type="button"
        class="v4-map-control-rail__btn"
        aria-label="Center on Home"
        :disabled="homeDisabled"
        @click="emit('centerHome')"
      >
        <UIcon name="i-lucide-home" class="size-4" />
      </button>
    </UTooltip>
    <slot name="style" />
  </div>
</template>