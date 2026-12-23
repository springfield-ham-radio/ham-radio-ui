<script setup lang="ts">
import type { RadioMemoryConfig, RadioMemoryMap, RadioSettings } from '@springfield/ham-radio-api';
import { codecStructInstanceAddress, describeMemoryMap, formatCodecAddress } from '~/utils/codec-display';
import {
  buildCopySegments,
  buildSettingsFieldRows,
  buildStructRailRows,
  defaultSettingsStructId,
  driverBitView,
  fieldRowCounts,
  formatFieldRowCounts,
  profileForStruct,
  recordByteCells,
  searchDriverCodec,
  structCopyHeaderSpan,
  type DriverCodecGroupBy,
  type DriverFieldRow,
} from '~/utils/codec-driver-view';
import { rememberedDriverStructId, rememberDriverStructId } from '~/utils/driver-codec-view-store';

const props = defineProps<{
  memoryMap: RadioMemoryMap;
  modelId?: string;
  decoded?: RadioSettings;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
}>();

const described = computed(() => describeMemoryMap(props.memoryMap));
const groupBy = ref<DriverCodecGroupBy>('offset');
const selectedStructId = ref<string>();
const copyIndex = ref(0);
const selectedFieldId = ref<string>();
const hoveredFieldId = ref<string>();

watch(
  () => [props.memoryMap, props.modelId] as const,
  () => {
    selectedStructId.value = defaultSettingsStructId(
      described.value,
      props.memoryMap,
      rememberedDriverStructId(props.modelId, 'settings'),
    );
    copyIndex.value = 0;
    selectedFieldId.value = undefined;
  },
  { immediate: true },
);

watch(selectedStructId, (structId, previous) => {
  if (structId) {
    rememberDriverStructId(props.modelId, 'settings', structId);
  }

  if (previous !== undefined && structId !== previous) {
    copyIndex.value = 0;
    selectedFieldId.value = undefined;
  }
});

const selectedStruct = computed(() =>
  described.value.structs.find((struct) => struct.id === selectedStructId.value) ?? described.value.structs[0],
);
const profile = computed(() =>
  selectedStruct.value ? profileForStruct(props.memoryMap, selectedStruct.value.id) : undefined,
);

const railRows = computed(() => buildStructRailRows(described.value));
const copySegments = computed(() =>
  selectedStruct.value ? buildCopySegments(props.memoryMap, selectedStruct.value, props.decoded) : [],
);
const selectedCopyLabel = computed(
  () => copySegments.value.find((segment) => segment.index === copyIndex.value)?.label ?? `Copy ${copyIndex.value}`,
);
const fieldRows = computed(() =>
  selectedStruct.value
    ? buildSettingsFieldRows({
        memoryMap: props.memoryMap,
        struct: selectedStruct.value,
        copyIndex: copyIndex.value,
        decoded: props.decoded,
        contents: props.contents,
        memoryConfig: props.memoryConfig,
        groupBy: groupBy.value,
      })
    : [],
);
const countsLabel = computed(() => formatFieldRowCounts(fieldRowCounts(fieldRows.value)));

const byteCells = computed(() =>
  selectedStruct.value
    ? recordByteCells({
        struct: selectedStruct.value,
        copyIndex: copyIndex.value,
        contents: props.contents,
        memoryConfig: props.memoryConfig,
        selectedFieldId: selectedFieldId.value,
        linkedFieldId: hoveredFieldId.value,
      })
    : [],
);

const bitView = computed(() =>
  selectedStruct.value
    ? driverBitView({
        struct: selectedStruct.value,
        copyIndex: copyIndex.value,
        fieldId: selectedFieldId.value,
        cells: byteCells.value,
      })
    : undefined,
);

const markerLabel = computed(() => {
  const struct = selectedStruct.value;

  if (!struct) {
    return '';
  }

  const copy = struct.count > 1 ? ` · ${selectedCopyLabel.value}` : '';
  return `${struct.id}${copy} ${formatCodecAddress(codecStructInstanceAddress(struct, copyIndex.value))}`;
});

function onSelectOffset(offset: number): void {
  selectedFieldId.value = byteCells.value.find((cell) => cell.offset === offset)?.fieldId;
}

function onSelectRow(row: DriverFieldRow): void {
  selectedFieldId.value = row.slot.id;
}

function onSearch(query: string): void {
  const hit = searchDriverCodec({ memoryMap: props.memoryMap, view: described.value, query })[0];

  if (!hit) {
    return;
  }

  selectedStructId.value = hit.structId;
  copyIndex.value = hit.copyIndex ?? 0;
  selectedFieldId.value = hit.fieldId;
}
</script>

<template>
  <div class="flex min-h-0 flex-1 gap-3 overflow-hidden" data-test="driver-settings-map">
    <aside class="v4-driver-codec-rail flex min-h-0 shrink-0 flex-col border-e border-default pe-3">
      <RadioDriverCodecRail
        title="Settings structs"
        :count-label="String(railRows.length)"
        search-placeholder="Struct, field, label, menu, or address"
        :struct-rows="railRows"
        :selected-struct-id="selectedStructId"
        grow
        @update:selected-struct-id="selectedStructId = $event"
        @search="onSearch"
      />
    </aside>

    <div class="min-h-0 flex-1 overflow-auto pe-1" data-test="driver-settings-scroll">
      <RadioDriverCodecAddressMap
        v-if="selectedStruct"
        :structs="described.structs"
        :selected-struct-id="selectedStruct.id"
        :selected-index="copyIndex"
        :marker-label="markerLabel"
        caption="settings structs only · repeats drawn per instance"
        @select-struct="selectedStructId = $event"
      />

      <div v-if="selectedStruct" class="mt-3 space-y-3">
        <div data-test="driver-struct-header">
          <h3 class="font-mono text-sm font-semibold text-highlighted">
            {{ selectedStruct.id }}<span v-if="profile" class="font-sans font-normal text-muted"> · {{ profile.label }}</span>
          </h3>
          <p class="font-mono text-xs text-muted tabular-nums">
            {{ structCopyHeaderSpan(selectedStruct, copyIndex, profile) }}
          </p>
        </div>

        <div v-if="copySegments.length > 1" class="flex flex-wrap items-center gap-1" data-test="driver-copy-picker">
          <span class="me-1 text-xs text-muted">Copy</span>
          <UButton
            v-for="segment in copySegments"
            :key="segment.index"
            size="xs"
            :color="copyIndex === segment.index ? 'primary' : 'neutral'"
            :variant="copyIndex === segment.index ? 'solid' : 'outline'"
            :aria-pressed="copyIndex === segment.index"
            @click="copyIndex = segment.index"
          >
            {{ segment.label }}
            <span v-if="segment.inUse" class="ms-1 text-[10px] font-semibold tracking-wide">IN USE</span>
          </UButton>
        </div>

        <RadioDriverCodecByteStrip
          title="Byte layout"
          :subtitle="`${selectedStruct.layout.recordSize} B`"
          :cells="byteCells"
          legend
          @select-offset="onSelectOffset"
        />

        <RadioDriverCodecBitView
          v-if="bitView"
          :offset="bitView.offset"
          :address="bitView.address"
          :byte-hex="bitView.byteHex"
          :byte-value="bitView.byteValue"
          :slots="bitView.slots"
          :selected-field-id="selectedFieldId"
          @select-field="selectedFieldId = $event"
        />

        <div class="flex flex-wrap items-center justify-between gap-2" data-test="driver-group-by">
          <div class="flex items-center gap-1">
            <span class="me-1 text-xs text-muted">Group by</span>
            <UButton
              size="xs"
              :color="groupBy === 'offset' ? 'primary' : 'neutral'"
              :variant="groupBy === 'offset' ? 'solid' : 'outline'"
              :aria-pressed="groupBy === 'offset'"
              label="Offset"
              @click="groupBy = 'offset'"
            />
            <UButton
              size="xs"
              :color="groupBy === 'menu' ? 'primary' : 'neutral'"
              :variant="groupBy === 'menu' ? 'solid' : 'outline'"
              :aria-pressed="groupBy === 'menu'"
              label="Menu group"
              @click="groupBy = 'menu'"
            />
          </div>
          <p class="text-xs text-muted tabular-nums">{{ countsLabel }}</p>
        </div>

        <RadioDriverCodecFieldTable
          :rows="fieldRows"
          :selected-field-id="selectedFieldId"
          :group-sections="groupBy === 'menu'"
          @select-field="onSelectRow"
          @hover-field="hoveredFieldId = $event?.slot.id"
        />
      </div>
    </div>
  </div>
</template>
