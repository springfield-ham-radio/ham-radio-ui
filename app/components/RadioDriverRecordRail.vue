<script setup lang="ts">
import type { RadioMemoryMap, RadioProgrammedChannel, RadioSettings } from '@springfield/ham-radio-api';
import { describeMemoryMap } from '~/utils/codec-display';
import { useDriverRailSlashFocus } from '~/composables/useDriverRailSlashFocus';
import {
  applyDriverRecordFilter,
  buildDriverChannelRailRows,
  buildDriverRecordRailSections,
  driverRailAdjacentRecordIndex,
  driverRegularChannelCapacity,
  driverShowSpecialFilter,
  filterDriverChannelRailRows,
  formatDriverRailCount,
  type DriverChannelRailRow,
  type DriverRecordFilter,
} from '~/utils/driver-rail-view';

const props = defineProps<{
  memoryMap: RadioMemoryMap;
  channels: readonly RadioProgrammedChannel[];
  decoded?: RadioSettings;
  selectedIndex: number;
  filter: DriverRecordFilter;
}>();

const emit = defineEmits<{
  'update:selectedIndex': [index: number];
  'update:filter': [filter: DriverRecordFilter];
  search: [query: string];
}>();

const search = ref('');
const searchInput = ref<HTMLInputElement>();
useDriverRailSlashFocus(searchInput);

const recordsStruct = computed(
  () => describeMemoryMap(props.memoryMap).structs.find((struct) => struct.id === props.memoryMap.channelBindings?.records),
);

const allRows = computed(() =>
  buildDriverChannelRailRows(props.memoryMap, props.channels, props.decoded, recordsStruct.value),
);

const usedRegularCount = computed(
  () => allRows.value.filter((row) => row.kind === 'regular' && row.used).length,
);

const headerCount = computed(() =>
  formatDriverRailCount(usedRegularCount.value, driverRegularChannelCapacity(props.memoryMap)),
);

const filteredRows = computed(() => filterDriverChannelRailRows(allRows.value, search.value));

const visibleRows = computed(() => applyDriverRecordFilter(filteredRows.value, props.filter));

const sections = computed(() => buildDriverRecordRailSections(props.memoryMap, visibleRows.value, props.filter));

const flatRows = computed(() => sections.value.flatMap((section) => section.rows));

const showSections = computed(() => props.filter === 'all');

const emptyMessage = computed(() => (search.value.trim() ? `No records match ‘${search.value.trim()}’` : ''));

const segmentItems = computed(() => {
  const items: { label: string; value: DriverRecordFilter }[] = [
    { label: 'Used', value: 'used' },
    { label: 'All', value: 'all' },
  ];

  if (driverShowSpecialFilter(props.memoryMap)) {
    items.push({ label: 'Special', value: 'special' });
  }

  return items;
});

watch(search, (value) => emit('search', value));

function selectRow(row: DriverChannelRailRow): void {
  emit('update:selectedIndex', row.index);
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
  const next = driverRailAdjacentRecordIndex(flatRows.value, props.selectedIndex, direction);

  if (next !== undefined) {
    emit('update:selectedIndex', next);
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
  <p class="v4-driver-rail-topline flex items-baseline justify-between px-1 pb-2.5">
    <span class="text-[13px] font-semibold text-highlighted">Records</span>
    <span class="text-[11.5px] text-muted tabular-nums">{{ headerCount }}</span>
  </p>

  <label class="v4-driver-rail-search">
    <UIcon name="i-lucide-search" class="size-[13px] shrink-0" />
    <input
      ref="searchInput"
      v-model="search"
      type="search"
      class="min-w-0 flex-1 bg-transparent text-[12.5px] text-highlighted outline-none placeholder:text-muted"
      placeholder="Search name, #, or 0x…"
      data-test="driver-codec-search"
    />
    <kbd class="v4-driver-rail-kbd">/</kbd>
  </label>

  <div class="v4-driver-rail-seg mt-2" role="tablist" aria-label="Record filter">
    <button
      v-for="item in segmentItems"
      :key="item.value"
      type="button"
      role="tab"
      class="v4-driver-rail-seg-item"
      :class="{ 'v4-driver-rail-seg-item--on': filter === item.value }"
      :aria-selected="filter === item.value"
      :data-test="`driver-record-filter-${item.value}`"
      @click="emit('update:filter', item.value)"
    >
      {{ item.label }}
    </button>
  </div>

  <div
    class="mt-1 grid shrink-0 grid-cols-[34px_1fr_auto_16px] gap-x-2 px-2.5 pb-1.5 text-[10.5px] font-semibold tracking-wide text-muted uppercase"
  >
    <span>#</span>
    <span>Name</span>
    <span class="text-right">MHz</span>
    <span aria-hidden="true" />
  </div>

  <div
    class="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2 outline-none"
    tabindex="0"
    data-test="driver-record-rail-list"
    @keydown="onListKeydown"
  >
    <template v-if="flatRows.length > 0">
      <template v-for="section in sections" :key="section.id">
        <div
          v-if="showSections && (section.title || section.subgroup)"
          class="v4-driver-rail-section"
          :class="{ 'v4-driver-rail-section--sticky': section.title }"
        >
          <span v-if="section.title">{{ section.title }}</span>
          <span v-if="section.countLabel" class="font-medium text-muted">{{ section.countLabel }}</span>
        </div>
        <p v-if="showSections && section.subgroup" class="v4-driver-rail-subgroup">{{ section.subgroup }}</p>

        <button
          v-for="row in section.rows"
          :key="row.index"
          type="button"
          class="v4-driver-rail-record-row"
          :class="{ 'v4-driver-rail-record-row--selected': row.index === selectedIndex }"
          :aria-pressed="row.index === selectedIndex"
          :title="row.addressTooltip"
          :data-test="`driver-record-row-${row.index}`"
          @click="selectRow(row)"
        >
          <span class="font-mono text-[12px] tabular-nums" :class="row.index === selectedIndex ? 'text-highlighted' : 'text-muted'">
            {{ row.indexLabel }}
          </span>
          <span
            class="truncate"
            :class="{
              'text-muted italic': row.nameVariant === 'unnamed' || row.nameVariant === 'empty',
            }"
          >
            {{ row.name }}
          </span>
          <span
            class="font-mono text-right text-[12px] tabular-nums"
            :class="row.frequencyMuted ? 'text-muted' : 'text-highlighted'"
          >
            {{ row.frequencyLabel }}
          </span>
          <span class="flex items-center justify-center text-muted">
            <UIcon v-if="row.locked" name="i-lucide-lock" class="size-3" />
          </span>
        </button>
      </template>
    </template>

    <div v-else-if="emptyMessage" class="px-3.5 py-5 text-center" data-test="driver-record-rail-empty">
      <p class="text-[12.5px] text-highlighted">{{ emptyMessage }}</p>
      <p class="mt-1 text-[11.5px] text-muted">Searches name, #, and 0x address</p>
    </div>
  </div>
  </div>
</template>