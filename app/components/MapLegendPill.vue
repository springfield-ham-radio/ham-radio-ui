<script setup lang="ts">
import MapLayerShapeIcon from '~/components/MapLayerShapeIcon.vue';
import { mapLayerShape } from '~/utils/map-marker-shapes';
import type { MapPageLayerControlKey } from '~/utils/map-page-settings';
import type { MapMarkerShape } from '~/utils/map-marker-shapes';

defineProps<{
  activeLayers?: readonly MapPageLayerControlKey[];
  legendShapes?: readonly MapMarkerShape[];
}>();
</script>

<template>
  <UPopover :content="{ side: 'top', align: 'start' }">
    <button type="button" class="v4-map-legend-pill v4-map-surface" data-test="map-legend-pill">
      <span v-if="(legendShapes ?? activeLayers ?? []).length > 0" class="flex items-center gap-1" aria-hidden="true">
        <template v-if="legendShapes">
          <MapLayerShapeIcon v-for="(shape, index) in legendShapes" :key="`${shape}-${index}`" :shape="shape" :size="11" />
        </template>
        <template v-else>
          <MapLayerShapeIcon
            v-for="layer in activeLayers"
            :key="layer"
            :shape="mapLayerShape(layer!)"
            :size="11"
          />
        </template>
      </span>
      <span>Legend</span>
      <UIcon name="i-lucide-chevron-up" class="size-3.5" aria-hidden="true" />
    </button>
    <template #content>
      <div class="v4-map-legend-popover flex flex-col gap-3 p-3 text-xs">
        <slot />
      </div>
    </template>
  </UPopover>
</template>