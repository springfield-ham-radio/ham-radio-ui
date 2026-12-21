<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import { mapStyleButtonLabel, mapStyleMenuItems } from '~/utils/map-style-menu';
import type { StationLogMapStylePreference } from '~/utils/station-log-map';

const colorMode = useColorMode();
const { mapStyle, customMapStyleUrl, setMapStyle } = useAppearanceSettings();

const items = computed<DropdownMenuItem[][]>(() => [
  mapStyleMenuItems(Boolean(customMapStyleUrl.value.trim())).map((item) => ({
    label: item.label,
    onSelect: () => setMapStyle(item.value),
  })),
]);

const label = computed(() => mapStyleButtonLabel(mapStyle.value, colorMode.value));
</script>

<template>
  <UDropdownMenu :items="items">
  <button type="button" class="v4-map-style-trigger text-xs font-medium">
    {{ label }}
    <UIcon name="i-lucide-chevron-down" class="size-3.5 opacity-70" />
  </button>
  </UDropdownMenu>
</template>