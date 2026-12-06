<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue';
import {
  MAP_PAGE_LAYER_CONTROLS,
  mapLayerChipSwatch,
  type MapPageLayerControlKey,
  type MapPageSettings,
} from '~/utils/map-page-settings';

const props = defineProps<{
  settings: Pick<
    MapPageSettings,
    'repeaters' | 'channels' | 'log' | 'aprs' | 'stations' | 'trips'
  >;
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

function layerChipOnStyle(layerColor: string): Record<string, string> {
  return {
    backgroundColor: `color-mix(in srgb, ${layerColor} 22%, var(--ui-bg))`,
    borderColor: `color-mix(in srgb, ${layerColor} 48%, var(--ui-border))`,
    color: 'var(--ui-text-highlighted)',
  };
}
</script>

<template>
  <div
    role="toolbar"
    aria-label="Map layers"
    class="flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    @keydown="onLayerToolbarKeydown"
  >
    <UTooltip
      v-for="(control, index) in MAP_PAGE_LAYER_CONTROLS"
      :key="control.key"
      :text="layerChipActionLabel(control.label, layerEnabled(control.key))"
    >
      <UButton
        ref="layerChipButton"
        color="neutral"
        size="sm"
        :variant="layerEnabled(control.key) ? 'soft' : 'outline'"
        :label="control.label"
        :aria-label="layerChipActionLabel(control.label, layerEnabled(control.key))"
        :aria-pressed="layerEnabled(control.key)"
        :tabindex="layerChipFocusIndex === index ? 0 : -1"
        :trailing-icon="layerEnabled(control.key) ? 'i-lucide-eye' : 'i-lucide-eye-off'"
        :class="layerEnabled(control.key) ? undefined : 'text-muted'"
        :style="layerEnabled(control.key) ? layerChipOnStyle(mapLayerChipSwatch(control.key)) : undefined"
        @focus="onLayerChipFocus(index)"
        @click="emit('toggle', control.key, !layerEnabled(control.key))"
      >
        <template #leading>
          <span
            class="size-2 shrink-0 rounded-full"
            :class="layerEnabled(control.key) ? '' : 'bg-transparent'"
            :style="
              layerEnabled(control.key)
                ? { backgroundColor: mapLayerChipSwatch(control.key) }
                : { boxShadow: `inset 0 0 0 2px ${mapLayerChipSwatch(control.key)}` }
            "
            aria-hidden="true"
          />
        </template>
      </UButton>
    </UTooltip>
  </div>
</template>
