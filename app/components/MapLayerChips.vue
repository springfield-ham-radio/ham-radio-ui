<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue';
import MapLayerShapeIcon from '~/components/MapLayerShapeIcon.vue';
import {
  MAP_PAGE_LAYER_CONTROLS,
  type MapPageLayerControlKey,
  type MapPageSettings,
} from '~/utils/map-page-settings';
import { mapLayerShape, type MapMarkerShape } from '~/utils/map-marker-shapes';

export interface MapLayerChipItem {
  key: string;
  label: string;
  shape: MapMarkerShape;
}

const props = defineProps<{
  ariaLabel?: string;
  items?: readonly MapLayerChipItem[];
  settings?: Pick<
    MapPageSettings,
    'repeaters' | 'channels' | 'log' | 'aprs' | 'stations' | 'trips'
  >;
  counts: Record<string, number>;
  pressed?: (key: string) => boolean;
  compact?: boolean;
}>();

const emit = defineEmits<{
  toggle: [key: string, enabled: boolean];
}>();

const resolvedItems = computed<readonly MapLayerChipItem[]>(() => {
  if (props.items) {
    return props.items;
  }

  return MAP_PAGE_LAYER_CONTROLS.map((control) => ({
    key: control.key,
    label: control.label,
    shape: mapLayerShape(control.key),
  }));
});

const toolbarLabel = computed(() => props.ariaLabel ?? (props.settings ? 'Map layers' : 'Station types'));

const layerChipFocusIndex = ref(0);
const layerChipButtonRef = useTemplateRef<Array<ComponentPublicInstance | HTMLElement>>('layerChipButton');

function chipPressed(key: string): boolean {
  if (props.pressed) {
    return props.pressed(key);
  }

  if (props.settings) {
    return props.settings[key as MapPageLayerControlKey] === true;
  }

  return true;
}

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
  const count = resolvedItems.value.length;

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

function layerChipActionLabel(label: string, enabled: boolean): string {
  return enabled ? `Hide ${label}` : `Show ${label}`;
}
</script>

<template>
  <div
    role="toolbar"
    :aria-label="toolbarLabel"
    class="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    @keydown="onLayerToolbarKeydown"
  >
    <slot name="leading" />
    <UTooltip
      v-for="(control, index) in resolvedItems"
      :key="control.key"
      :text="layerChipActionLabel(control.label, chipPressed(control.key))"
    >
      <button
        ref="layerChipButton"
        type="button"
        class="v4-map-layer-chip"
        :class="[
          chipPressed(control.key) ? 'v4-map-layer-chip--on' : 'v4-map-layer-chip--off',
          compact ? 'v4-map-layer-chip--compact' : '',
        ]"
        :aria-label="layerChipActionLabel(control.label, chipPressed(control.key))"
        :aria-pressed="chipPressed(control.key)"
        :tabindex="layerChipFocusIndex === index ? 0 : -1"
        @focus="onLayerChipFocus(index)"
        @click="emit('toggle', control.key, !chipPressed(control.key))"
      >
        <MapLayerShapeIcon
          :shape="control.shape"
          :hollow="!chipPressed(control.key)"
          :size="compact ? 13 : 14"
        />
        <span>{{ control.label }}</span>
        <span class="v4-map-layer-chip__count">{{ counts[control.key] ?? 0 }}</span>
      </button>
    </UTooltip>
  </div>
</template>