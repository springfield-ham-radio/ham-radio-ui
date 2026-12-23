<script setup lang="ts">
import type { RadioMemoryMap } from '@springfield/ham-radio-api';
import { describeMemoryMap } from '~/utils/codec-display';
import { useDriverRailSlashFocus } from '~/composables/useDriverRailSlashFocus';
import {
  buildDriverSettingsRailGroups,
  driverRailAdjacentRow,
  filterDriverSettingsRailGroups,
  flattenDriverSettingsRailRows,
  type DriverSettingsRailRow,
} from '~/utils/driver-rail-view';

const props = defineProps<{
  memoryMap: RadioMemoryMap;
  selectedStructId?: string;
}>();

const emit = defineEmits<{
  'update:selectedStructId': [structId: string];
  search: [query: string];
}>();

const search = ref('');
const searchInput = ref<HTMLInputElement>();
useDriverRailSlashFocus(searchInput);

const described = computed(() => describeMemoryMap(props.memoryMap));
const groups = computed(() => buildDriverSettingsRailGroups(described.value, props.memoryMap));
const visibleGroups = computed(() => filterDriverSettingsRailGroups(groups.value, search.value));
const flatRows = computed(() => flattenDriverSettingsRailRows(visibleGroups.value));

const structCount = computed(() => groups.value.reduce((count, group) => count + group.rows.length, 0));

const emptyMessage = computed(() => (search.value.trim() ? `No settings match ‘${search.value.trim()}’` : ''));

watch(search, (value) => emit('search', value));

function selectRow(row: DriverSettingsRailRow): void {
  emit('update:selectedStructId', row.id);
}

function onListKeydown(event: KeyboardEvent): void {
  const direction =
    event.key === 'ArrowDown'
      ? 'down'
      : event.key === 'ArrowUp'
        ? 'up'
        : event.key === 'Home'
          ? 'home'
          : event.key === 'End'
            ? 'end'
            : undefined;

  if (!direction) {
    return;
  }

  event.preventDefault();
  const next = driverRailAdjacentRow(flatRows.value.map((row) => ({ id: row.id })), props.selectedStructId, direction);

  if (next) {
    emit('update:selectedStructId', next);
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
  <p class="v4-driver-rail-topline flex items-baseline justify-between px-1 pb-2.5">
    <span class="text-[13px] font-semibold text-highlighted">Settings</span>
    <span class="text-[11.5px] text-muted tabular-nums">{{ structCount }} structs</span>
  </p>

  <label class="v4-driver-rail-search">
    <UIcon name="i-lucide-search" class="size-[13px] shrink-0" />
    <input
      ref="searchInput"
      v-model="search"
      type="search"
      class="min-w-0 flex-1 bg-transparent text-[12.5px] text-highlighted outline-none placeholder:text-muted"
      placeholder="Search settings…"
      data-test="driver-codec-search"
    />
    <kbd class="v4-driver-rail-kbd">/</kbd>
  </label>

  <div
    class="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2 pt-2 outline-none"
    tabindex="0"
    data-test="driver-settings-rail-list"
    @keydown="onListKeydown"
  >
    <template v-if="flatRows.length > 0">
      <template v-for="(group, groupIndex) in visibleGroups" :key="group.id">
        <div class="v4-driver-rail-group" :class="{ 'v4-driver-rail-group--first': groupIndex === 0 }">
          <span>{{ group.label }}</span>
          <span class="font-medium tabular-nums">{{ group.rows.length }}</span>
        </div>

        <button
          v-for="row in group.rows"
          :key="row.id"
          type="button"
          class="v4-driver-rail-settings-row"
          :class="{ 'v4-driver-rail-settings-row--selected': row.id === selectedStructId }"
          :aria-pressed="row.id === selectedStructId"
          :data-test="`driver-settings-row-${row.id}`"
          @click="selectRow(row)"
        >
          <span class="flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium leading-snug">
            <span class="truncate">{{ row.label }}</span>
            <span v-if="row.copyChip" class="v4-driver-rail-copy-chip">×{{ row.copyChip }}</span>
          </span>
          <span class="font-mono text-[11px] leading-snug text-muted">{{ row.metaLine }}</span>
        </button>
      </template>
    </template>

    <div v-else-if="emptyMessage" class="px-3.5 py-5 text-center" data-test="driver-settings-rail-empty">
      <p class="text-[12.5px] text-highlighted">{{ emptyMessage }}</p>
      <p class="mt-1 text-[11.5px] text-muted">Struct, field, label, menu #, or 0x address</p>
    </div>
  </div>
  </div>
</template>