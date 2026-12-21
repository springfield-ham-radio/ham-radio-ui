<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue';
import MapLayerShapeIcon from '~/components/MapLayerShapeIcon.vue';
import {
  MAP_PAGE_LAYER_CONTROLS,
  type MapPageLayerControlKey,
  type MapPageSettings,
} from '~/utils/map-page-settings';
import { mapLayerShape } from '~/utils/map-marker-shapes';

const props = defineProps<{
  settings: Pick<
    MapPageSettings,
    'repeaters' | 'channels' | 'log' | 'aprs' | 'stations' | 'trips'
  >;
  counts: Record<MapPageLayerControlKey, number>;
}>();

const emit = defineEmits<{
  toggle: [key: MapPageLayerControlKey, enabled: boolean];
}>();

const layerChipFocusIndex = ref(0);
const layerChipButtonRef = useTemplateRef<Array<ComponentPublicInstance | HTMLElement>>('layerChipButton');

function focusLayerChip(index: number): void {
  const target = layerChipButtonRef.value?.[index];

  if (!target) {
    return;
  }

  const element = target instanceof HTMLElement ? target : target.$el;

  if (element instanceof HTMLElement) {
    element.focus();
  }
}

function onLayerChipFocus(index: number): void {
  layerChipFocusIndex.value = index;
}

function onLayerToolbarKeydown(event: KeyboardEvent): void {
  const count = MAP_PAGE_LAYER_CONTROLS.length;

  if (count === 0) {
    return;
  }

  let next = layerChipFocusIndex.value;

  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    next = (next + 1) % count;
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    next = (next - 1 + count) % count;
  } else {
    return;
  }

  event.preventDefault();
  layerChipFocusIndex.value = next;
  focusLayerChip(next);
}

function layerEnabled(key: MapPageLayerControlKey): boolean {
  return props.settings[key];
}

function layerChipActionLabel(label: string, enabled: boolean): string {
  return enabled ? `Hide ${label}` : `Show ${label}`;
}
</script>

<template>
  <div
    role="toolbar"
    aria-label="Map layers"
    class="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    @keydown="onLayerToolbarKeydown"
  >
    <UTooltip
      v-for="(control, index) in MAP_PAGE_LAYER_CONTROLS"
      :key="control.key"
      :text="layerChipActionLabel(control.label, layerEnabled(control.key))"
    >
      <button
        ref="layerChipButton"
        type="button"
        class="v4-map-layer-chip"
        :class="layerEnabled(control.key) ? 'v4-map-layer-chip--on' : 'v4-map-layer-chip--off'"
        :aria-label="layerChipActionLabel(control.label, layerEnabled(control.key))"
        :aria-pressed="layerEnabled(control.key)"
        :tabindex="layerChipFocusIndex === index ? 0 : -1"
        @focus="onLayerChipFocus(index)"
        @click="emit('toggle', control.key, !layerEnabled(control.key))"
      >
        <MapLayerShapeIcon
          :shape="mapLayerShape(control.key)"
          :hollow="!layerEnabled(control.key)"
          :size="14"
        />
        <span>{{ control.label }}</span>
        <span class="v4-map-layer-chip__count">{{ counts[control.key] }}</span>
      </button>
    </UTooltip>
  </div>
</template>
