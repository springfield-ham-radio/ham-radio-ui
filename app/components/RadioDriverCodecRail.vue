<script setup lang="ts">
import type { DriverChannelRailRow, DriverStructRailRow } from '~/utils/codec-driver-view';

const props = defineProps<{
  title: string;
  countLabel: string;
  searchPlaceholder: string;
  structRows?: readonly DriverStructRailRow[];
  channelRows?: readonly DriverChannelRailRow[];
  selectedStructId?: string;
  selectedChannelIndex?: number;
  usedOnly?: boolean;
  showUsedToggle?: boolean;
  showGoTo?: boolean;
  goToItems?: Array<{ index: number; label: string }>;
}>();

const emit = defineEmits<{
  'update:selectedStructId': [structId: string];
  'update:selectedChannelIndex': [index: number];
  'update:usedOnly': [value: boolean];
  search: [query: string];
  goTo: [index: number];
}>();

const search = ref('');

watch(search, (value) => {
  emit('search', value);
});
</script>

<template>
  <aside class="v4-driver-codec-rail flex min-h-0 shrink-0 flex-col gap-2 border-e border-default pe-3">
    <div>
      <p class="text-[10px] font-semibold tracking-wide text-muted uppercase">{{ title }} · {{ countLabel }}</p>
      <UInput
        v-model="search"
        size="xs"
        class="mt-2"
        :placeholder="searchPlaceholder"
        icon="i-lucide-search"
        data-test="driver-codec-search"
      />
    </div>

    <div v-if="showUsedToggle || showGoTo" class="flex items-center gap-2">
      <UButton
        v-if="showUsedToggle"
        size="xs"
        :color="usedOnly ? 'primary' : 'neutral'"
        :variant="usedOnly ? 'solid' : 'outline'"
        label="Used"
        @click="emit('update:usedOnly', true)"
      />
      <UButton
        v-if="showUsedToggle"
        size="xs"
        :color="!usedOnly ? 'primary' : 'neutral'"
        :variant="!usedOnly ? 'solid' : 'outline'"
        label="All"
        @click="emit('update:usedOnly', false)"
      />
      <UDropdownMenu
        v-if="showGoTo && goToItems && goToItems.length > 0"
        :items="[goToItems.map((item) => ({ label: item.label, onSelect: () => emit('goTo', item.index) }))]"
      >
        <UButton size="xs" color="neutral" variant="outline" label="Go to" trailing-icon="i-lucide-chevron-down" />
      </UDropdownMenu>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <button
        v-for="row in structRows ?? []"
        :key="row.id"
        type="button"
        class="mb-1 flex w-full flex-col rounded-md px-2 py-1.5 text-left text-xs ring-1 transition-colors"
        :class="
          row.id === selectedStructId
            ? 'bg-primary/10 text-highlighted ring-primary/50'
            : 'bg-default text-toned ring-default hover:bg-elevated'
        "
        @click="emit('update:selectedStructId', row.id)"
      >
        <span class="font-mono text-[11px] text-muted">{{ row.seekLabel }} {{ row.id }}</span>
        <span class="font-medium">{{ row.summary }}</span>
      </button>

      <button
        v-for="row in channelRows ?? []"
        :key="row.index"
        type="button"
        class="mb-1 flex w-full flex-col rounded-md px-2 py-1.5 text-left text-xs ring-1 transition-colors"
        :class="
          row.index === selectedChannelIndex
            ? 'bg-primary/10 text-highlighted ring-primary/50'
            : 'bg-default text-toned ring-default hover:bg-elevated'
        "
        @click="emit('update:selectedChannelIndex', row.index)"
      >
        <span class="font-mono text-[11px]">{{ row.numberLabel }} {{ row.name }}</span>
        <span class="text-muted">{{ row.frequencyLabel }}</span>
      </button>
    </div>
  </aside>
</template>