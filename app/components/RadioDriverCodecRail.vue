<script setup lang="ts">
import type { DriverChannelRailRow, DriverGoToItem, DriverStructRailRow } from '~/utils/codec-driver-view';

defineProps<{
  title: string;
  countLabel: string;
  searchPlaceholder?: string;
  structRows?: readonly DriverStructRailRow[];
  channelRows?: readonly DriverChannelRailRow[];
  selectedStructId?: string;
  selectedChannelIndex?: number;
  usedOnly?: boolean;
  showUsedToggle?: boolean;
  goToItems?: readonly DriverGoToItem[];
  grow?: boolean;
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
  <section class="flex min-h-0 flex-col gap-2" :class="grow ? 'flex-1' : 'shrink-0'">
    <div>
      <p class="text-[10px] font-semibold tracking-wide text-muted uppercase">{{ title }} · {{ countLabel }}</p>
      <UInput
        v-if="searchPlaceholder"
        v-model="search"
        size="xs"
        class="mt-2 w-full"
        :placeholder="searchPlaceholder"
        icon="i-lucide-search"
        data-test="driver-codec-search"
      />
    </div>

    <div v-if="showUsedToggle || (goToItems && goToItems.length > 0)" class="flex items-center gap-1">
      <template v-if="showUsedToggle">
        <UButton
          size="xs"
          :color="usedOnly ? 'primary' : 'neutral'"
          :variant="usedOnly ? 'solid' : 'outline'"
          label="Used"
          :aria-pressed="usedOnly"
          @click="emit('update:usedOnly', true)"
        />
        <UButton
          size="xs"
          :color="!usedOnly ? 'primary' : 'neutral'"
          :variant="!usedOnly ? 'solid' : 'outline'"
          label="All"
          :aria-pressed="!usedOnly"
          @click="emit('update:usedOnly', false)"
        />
      </template>
      <UDropdownMenu
        v-if="goToItems && goToItems.length > 0"
        :items="[goToItems.map((item) => ({ label: item.label, onSelect: () => emit('goTo', item.index) }))]"
      >
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          label="Go to"
          trailing-icon="i-lucide-chevron-down"
          data-test="driver-go-to"
        />
      </UDropdownMenu>
    </div>

    <div class="min-h-0 overflow-y-auto pe-1" :class="grow ? 'flex-1' : ''">
      <button
        v-for="row in structRows ?? []"
        :key="row.id"
        type="button"
        class="mb-1 flex w-full flex-col rounded-md px-2 py-1.5 text-left text-xs ring-1 transition-colors"
        :class="
          row.id === selectedStructId
            ? 'bg-primary/10 text-highlighted ring-2 ring-primary'
            : 'bg-default text-toned ring-default hover:bg-elevated'
        "
        :aria-pressed="row.id === selectedStructId"
        @click="emit('update:selectedStructId', row.id)"
      >
        <span class="font-mono text-[11px] tabular-nums">
          <span class="text-muted">{{ row.seekLabel }}</span> {{ row.id }}
        </span>
        <span class="text-[11px]">
          <span class="font-medium tabular-nums">{{ row.summary }}</span>
          <span v-if="row.roleLabel" class="text-muted"> · {{ row.roleLabel }}</span>
        </span>
      </button>

      <button
        v-for="row in channelRows ?? []"
        :key="row.index"
        type="button"
        class="mb-1 flex w-full items-baseline gap-2 rounded-md px-2 py-1 text-left text-xs ring-1 transition-colors"
        :class="
          row.index === selectedChannelIndex
            ? 'bg-primary/10 text-highlighted ring-2 ring-primary'
            : row.used
              ? 'bg-default text-toned ring-default hover:bg-elevated'
              : 'bg-default text-muted ring-default hover:bg-elevated'
        "
        :aria-pressed="row.index === selectedChannelIndex"
        @click="emit('update:selectedChannelIndex', row.index)"
      >
        <span class="font-mono text-[11px] tabular-nums">{{ row.specialLabel ?? row.numberLabel }}</span>
        <span class="min-w-0 flex-1 truncate">{{ row.name }}</span>
        <span class="font-mono text-[11px] text-muted tabular-nums">{{ row.frequencyLabel.replace(' MHz', '') }}</span>
      </button>
    </div>
  </section>
</template>
