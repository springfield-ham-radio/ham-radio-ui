<script setup lang="ts">
import type { RadioMemoryConfig, RadioMemoryMap, RadioSettings } from '@springfield/ham-radio-api';
import { codecStructInstanceAddress, describeMemoryMap, formatCodecAddress } from '~/utils/codec-display';
import {
  buildChannelRailRows,
  buildGoToItems,
  buildStructRailRows,
  channelBindingsDecoded,
  channelBoundStructs,
  channelRecordCount,
  channelRecordFieldRows,
  channelRecordUsed,
  channelSummaryCards,
  driverBitView,
  filterChannelRailRows,
  recordByteCells,
  type DriverFieldRow,
} from '~/utils/codec-driver-view';

const props = defineProps<{
  memoryMap: RadioMemoryMap;
  decoded?: RadioSettings;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
}>();

interface FieldRef {
  structId: string;
  fieldId: string;
}

const described = computed(() => describeMemoryMap(props.memoryMap));
const channelStructs = computed(() => channelBoundStructs(described.value));
const structRailRows = computed(() =>
  buildStructRailRows({ ...described.value, structs: channelStructs.value }),
);
const channels = computed(() => channelBindingsDecoded(props.memoryMap, props.decoded));
const recordCount = computed(() => channelRecordCount(props.memoryMap));
const usedOnly = ref(true);
const recordQuery = ref('');
const selected = ref<FieldRef>();
const hovered = ref<FieldRef>();
const selectedRailStructId = ref<string>();

const allRows = computed(() => buildChannelRailRows(props.memoryMap, channels.value, false, props.decoded));
const usedCount = computed(() => allRows.value.filter((row) => row.used).length);
const railRows = computed(() =>
  filterChannelRailRows(usedOnly.value ? allRows.value.filter((row) => row.used) : allRows.value, recordQuery.value),
);
const goToItems = computed(() => buildGoToItems(props.memoryMap));

const recordIndex = ref(allRows.value.find((row) => row.used)?.index ?? 0);

watch(
  () => props.decoded,
  () => {
    if (!channelRecordUsed(props.memoryMap, props.decoded, recordIndex.value)) {
      recordIndex.value = allRows.value.find((row) => row.used)?.index ?? recordIndex.value;
    }
  },
);

const recordUsed = computed(() => channelRecordUsed(props.memoryMap, props.decoded, recordIndex.value));

const fieldRows = computed(() =>
  channelRecordFieldRows({
    memoryMap: props.memoryMap,
    index: recordIndex.value,
    decoded: props.decoded,
    contents: props.contents,
    memoryConfig: props.memoryConfig,
  }),
);

const summary = computed(() => channelSummaryCards(props.memoryMap, channels.value, recordIndex.value));

const strips = computed(() =>
  channelStructs.value.map((struct) => ({
    struct,
    cells: recordByteCells({
      struct,
      copyIndex: recordIndex.value,
      contents: props.contents,
      memoryConfig: props.memoryConfig,
      selectedFieldId: selected.value?.structId === struct.id ? selected.value.fieldId : undefined,
      linkedFieldId: hovered.value?.structId === struct.id ? hovered.value.fieldId : undefined,
    }),
  })),
);

const bitView = computed(() => {
  const strip = strips.value.find((entry) => entry.struct.id === selected.value?.structId);

  return strip
    ? driverBitView({
        struct: strip.struct,
        copyIndex: recordIndex.value,
        fieldId: selected.value?.fieldId,
        cells: strip.cells,
      })
    : undefined;
});

const selectedName = computed(() => {
  const entry = channels.value.find((channel) => channel.channelNumber === recordIndex.value);
  const channel = entry?.radioChannel;
  return channel && typeof channel !== 'string' ? channel.name?.trim() : '';
});

const recordLabel = computed(() => String(recordIndex.value).padStart(3, '0'));

const addressSubtitle = computed(() => {
  const parts = channelStructs.value.map(
    (struct) => `${struct.id} ${formatCodecAddress(codecStructInstanceAddress(struct, recordIndex.value))}`,
  );
  const strides = channelStructs.value.map((struct) => struct.stride ?? struct.layout.recordSize).join(' / ');

  return `${parts.join(' · ')} · record index ${recordIndex.value} · stride ${strides}`;
});

function selectRecord(index: number): void {
  recordIndex.value = Math.min(Math.max(index, 0), Math.max(recordCount.value - 1, 0));
}

function onSelectOffset(structId: string, offset: number): void {
  const fieldId = strips.value.find((entry) => entry.struct.id === structId)?.cells.find((cell) => cell.offset === offset)?.fieldId;
  selected.value = fieldId ? { structId, fieldId } : undefined;
}

function onSelectRow(row: DriverFieldRow): void {
  selected.value = { structId: row.structId, fieldId: row.slot.id };
}

function onHoverRow(row: DriverFieldRow | undefined): void {
  hovered.value = row ? { structId: row.structId, fieldId: row.slot.id } : undefined;
}

function onRecordSearch(query: string): void {
  recordQuery.value = query;
  const address = Number.parseInt(query.trim().replace(/^0x/i, ''), 16);

  if (!/^0x/i.test(query.trim()) || Number.isNaN(address)) {
    return;
  }

  for (const struct of channelStructs.value) {
    const stride = struct.stride ?? struct.layout.recordSize;
    const index = Math.floor((address - struct.seek) / Math.max(stride, 1));

    if (index >= 0 && index < struct.count) {
      recordQuery.value = '';
      usedOnly.value = false;
      selectRecord(index);
      return;
    }
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 gap-3 overflow-hidden" data-test="driver-channels-map">
    <aside class="v4-driver-codec-rail flex min-h-0 shrink-0 flex-col gap-3 border-e border-default pe-3">
      <RadioDriverCodecRail
        title="Channel structs"
        :count-label="String(structRailRows.length)"
        :struct-rows="structRailRows"
        :selected-struct-id="selectedRailStructId"
        @update:selected-struct-id="selectedRailStructId = $event"
      />
      <RadioDriverCodecRail
        title="Records"
        :count-label="`${usedCount} used / ${recordCount}`"
        search-placeholder="Name, number, or 0x address"
        :channel-rows="railRows"
        :selected-channel-index="recordIndex"
        :used-only="usedOnly"
        show-used-toggle
        :go-to-items="goToItems"
        grow
        @update:selected-channel-index="selectRecord"
        @update:used-only="usedOnly = $event"
        @go-to="selectRecord"
        @search="onRecordSearch"
      />
    </aside>

    <div class="min-h-0 flex-1 overflow-auto pe-1" data-test="driver-channels-scroll">
      <RadioDriverCodecAddressMap
        :structs="channelStructs"
        :selected-index="recordIndex"
        :selected-struct-id="selectedRailStructId"
        tick-every
        :marker-label="`Ch ${recordLabel} in each`"
        caption="channel structs · selected record ticked in each"
      />

      <div class="mt-3 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-2" data-test="driver-record-header">
          <div>
            <h3 class="flex items-center gap-2 text-sm font-semibold text-highlighted">
              <span class="font-mono">Ch {{ recordLabel }}</span>
              <span>· {{ selectedName || (recordUsed ? 'no name' : '—') }}</span>
              <UBadge
                :color="recordUsed ? 'success' : 'neutral'"
                variant="subtle"
                size="sm"
                :label="recordUsed ? 'In use' : 'Empty'"
              />
            </h3>
            <p class="font-mono text-xs text-muted tabular-nums">{{ addressSubtitle }}</p>
          </div>
          <div class="flex items-center gap-1">
            <UButton
              icon="i-lucide-chevron-left"
              size="xs"
              color="neutral"
              variant="outline"
              aria-label="Previous record"
              :disabled="recordIndex <= 0"
              @click="selectRecord(recordIndex - 1)"
            />
            <span class="min-w-12 text-center font-mono text-xs tabular-nums">{{ recordLabel }}</span>
            <UButton
              icon="i-lucide-chevron-right"
              size="xs"
              color="neutral"
              variant="outline"
              aria-label="Next record"
              :disabled="recordIndex >= recordCount - 1"
              @click="selectRecord(recordIndex + 1)"
            />
          </div>
        </div>

        <div v-if="summary.length > 0" class="grid gap-2 sm:grid-cols-3 xl:grid-cols-4" data-test="driver-channel-summary">
          <div
            v-for="card in summary"
            :key="card.label"
            class="rounded-lg bg-elevated px-2 py-1.5 text-xs ring-1 ring-default"
          >
            <p class="text-muted">{{ card.label }}</p>
            <p class="font-medium text-highlighted tabular-nums">
              {{ card.value }}
              <span v-if="card.menu" class="v4-driver-menu-chip ms-1 rounded px-1 text-[10px] font-normal">{{ card.menu }}</span>
            </p>
          </div>
        </div>

        <div class="flex flex-wrap gap-4">
          <RadioDriverCodecByteStrip
            v-for="strip in strips"
            :key="strip.struct.id"
            :title="`${strip.struct.id} (${strip.struct.layout.recordSize} B)`"
            :subtitle="formatCodecAddress(codecStructInstanceAddress(strip.struct, recordIndex))"
            :cells="strip.cells"
            @select-offset="(offset) => onSelectOffset(strip.struct.id, offset)"
          />
        </div>
        <RadioDriverCodecByteLegend />

        <RadioDriverCodecBitView
          v-if="bitView && selected"
          :offset="bitView.offset"
          :address="bitView.address"
          :byte-hex="bitView.byteHex"
          :byte-value="bitView.byteValue"
          :slots="bitView.slots"
          :selected-field-id="selected.fieldId"
          @select-field="selected = { structId: selected!.structId, fieldId: $event }"
        />

        <RadioDriverCodecFieldTable
          :rows="fieldRows"
          :selected-field-id="selected?.fieldId"
          :selected-struct-id="selected?.structId"
          group-sections
          @select-field="onSelectRow"
          @hover-field="onHoverRow"
        />
      </div>
    </div>
  </div>
</template>
