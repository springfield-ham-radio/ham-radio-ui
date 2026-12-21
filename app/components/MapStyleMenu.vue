<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { mapStyleButtonLabel, mapStyleMenuItems } from '~/utils/map-style-menu';

const props = withDefaults(
  defineProps<{
    variant?: 'inline' | 'rail';
  }>(),
  {
    variant: 'inline',
  },
);

const colorMode = useColorMode();
const { mapStyle, customMapStyleUrl, setMapStyle } = useAppearanceSettings();

const items = computed<DropdownMenuItem[][]>(() => [
  mapStyleMenuItems(Boolean(customMapStyleUrl.value?.trim())).map((item) => ({
    label: item.label,
    type: 'checkbox' as const,
    checked: mapStyle.value === item.value,
    onSelect: () => setMapStyle(item.value),
  })),
]);

const label = computed(() => mapStyleButtonLabel(mapStyle.value, colorMode.value));
const menuContent = computed(() =>
  props.variant === 'rail' ? { side: 'left' as const, align: 'start' as const } : { align: 'end' as const },
);
</script>

<template>
  <UDropdownMenu :items="items" :content="menuContent">
    <button
      v-if="variant === 'rail'"
      type="button"
      class="v4-map-control-rail__btn"
      :aria-label="label"
      :title="label"
    >
      <UIcon name="i-lucide-layers" class="size-4" />
    </button>
    <button v-else type="button" class="v4-map-style-trigger text-xs font-medium">
      {{ label }}
      <UIcon name="i-lucide-chevron-down" class="size-3.5" aria-hidden="true" />
    </button>
  </UDropdownMenu>
</template>
