<script setup lang="ts">
import type { MapPageLayerControlKey } from '~/utils/map-page-settings';
import { mapLayerShape } from '~/utils/map-marker-shapes';
import MapLayerShapeIcon from '~/components/MapLayerShapeIcon.vue';

defineProps<{
  activeLayers: readonly MapPageLayerControlKey[];
}>();
</script>

<template>
  <UPopover :content="{ side: 'top', align: 'start' }">
    <button type="button" class="v4-map-legend-pill pointer-events-auto" aria-haspopup="dialog">
      <span class="flex items-center gap-1">
        <MapLayerShapeIcon
          v-for="layer in activeLayers"
          :key="layer"
          :shape="mapLayerShape(layer)"
          :size="10"
        />
      </span>
      <span>Legend</span>
      <UIcon name="i-lucide-chevron-up" class="size-3.5 opacity-80" aria-hidden="true" />
    </button>
    <template #content>
      <div class="v4-map-legend-popover p-3 text-xs">
        <slot />
      </div>
    </template>
  </UPopover>
</template>