<script setup lang="ts">
import { computed } from 'vue';
import type { DropdownMenuItem } from '@nuxt/ui';
import {
  APRS_STATION_TYPE_LABEL,
  APRS_STATION_TYPES,
  type AprsStationType,
} from '~/utils/aprs-type-filter';
import type { MapLayerChipItem } from '~/components/MapLayerChips.vue';

const props = defineProps<{
  items: ReadonlyArray<MapLayerChipItem>;
  hiddenTypes: readonly AprsStationType[];
  typeShown: (type: AprsStationType) => boolean;
}>();

const emit = defineEmits<{
  toggle: [type: AprsStationType, shown: boolean];
}>();

const shownCount = computed(() => APRS_STATION_TYPES.length - props.hiddenTypes.length);

const triggerLabel = computed(() => {
  const total = APRS_STATION_TYPES.length;

  if (shownCount.value === total) {
    return 'Types';
  }

  return 'Types';
});

const triggerHint = computed(() => {
  const total = APRS_STATION_TYPES.length;

  return shownCount.value === total ? `All ${total} shown` : `${shownCount.value} of ${total} shown`;
});

const menuItems = computed<DropdownMenuItem[][]>(() => [
  props.items.map((item) => {
    const type = item.key as AprsStationType;

    return {
      label: APRS_STATION_TYPE_LABEL[type] ?? item.label,
      type: 'checkbox' as const,
      checked: props.typeShown(type),
      onSelect: (event: Event) => {
        event.preventDefault();
        emit('toggle', type, !props.typeShown(type));
      },
    };
  }),
]);
</script>

<template>
  <UDropdownMenu :items="menuItems" :content="{ align: 'start' }">
    <UButton color="neutral" variant="outline" size="sm" trailing-icon="i-lucide-chevron-down">
      <span class="inline-flex items-center gap-1 text-xs">
        <span class="font-medium">{{ triggerLabel }}</span>
        <span class="text-muted">{{ triggerHint }}</span>
      </span>
    </UButton>
  </UDropdownMenu>
</template>