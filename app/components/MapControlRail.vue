<script setup lang="ts">
defineProps<{
  homeDisabled?: boolean;
}>();

const emit = defineEmits<{
  zoomIn: [];
  zoomOut: [];
  fit: [];
  centerHome: [];
}>();
</script>

<template>
  <div class="v4-map-control-rail v4-map-surface" role="toolbar" aria-label="Map controls" aria-orientation="vertical">
    <UTooltip text="Zoom in" :content="{ side: 'left' }">
      <button type="button" class="v4-map-control-rail__btn" aria-label="Zoom in" @click="emit('zoomIn')">
        <UIcon name="i-lucide-plus" class="size-4" />
      </button>
    </UTooltip>
    <UTooltip text="Zoom out" :content="{ side: 'left' }">
      <button type="button" class="v4-map-control-rail__btn" aria-label="Zoom out" @click="emit('zoomOut')">
        <UIcon name="i-lucide-minus" class="size-4" />
      </button>
    </UTooltip>
    <UTooltip text="Fit to data" :content="{ side: 'left' }">
      <button type="button" class="v4-map-control-rail__btn" aria-label="Fit to data" @click="emit('fit')">
        <UIcon name="i-lucide-scan" class="size-4" />
      </button>
    </UTooltip>
    <UTooltip :text="homeDisabled ? 'Set a Home location in Preferences → Stations' : 'Center on Home'" :content="{ side: 'left' }">
      <button
        type="button"
        class="v4-map-control-rail__btn"
        aria-label="Center on Home"
        :disabled="homeDisabled"
        @click="emit('centerHome')"
      >
        <UIcon name="i-lucide-house" class="size-4" />
      </button>
    </UTooltip>
    <slot name="style" />
  </div>
</template>
