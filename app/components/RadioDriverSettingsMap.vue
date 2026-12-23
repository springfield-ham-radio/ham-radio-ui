<script setup lang="ts">
import type { RadioMemoryConfig, RadioMemoryMap, RadioSettings } from '@springfield/ham-radio-api';
import { describeMemoryMap, formatCodecAddress, codecStructInstanceAddress } from '~/utils/codec-display';
import {
  bitSlotsAtRecordOffset,
  buildCopySegments,
  buildSettingsFieldRows,
  buildStructRailRows,
  defaultSettingsStructId,
  recordByteCells,
  searchDriverCodec,
  structCopyHeaderSpan,
  type DriverCodecGroupBy,
} from '~/utils/codec-driver-view';
import {
  rememberedDriverStructId,
  rememberDriverStructId,
} from '~/utils/driver-codec-view-store';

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
const searchQuery = ref('');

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

watch(selectedStructId, (structId) => {
  if (structId) {
    rememberDriverStructId(props.modelId, 'settings', structId);
  }
});

const selectedStruct = computed(() =>
  described.value.structs.find((struct) => struct.id === selectedStructId.value) ?? described.value.structs[0],
);

const railRows = computed(() => buildStructRailRows(described.value));
const copySegments = computed(() =>
  selectedStruct.value ? buildCopySegments(props.memoryMap, selectedStruct.value, props.decoded) : [],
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

const byteCells = computed(() =>
  selectedStruct.value
    ? recordByteCells({
        struct: selectedStruct.value,
        copyIndex: copyIndex.value,
        contents: props.contents,
        memoryConfig: props.memoryConfig,
        selectedFieldId: selectedFieldId.value,
      })
    : [],
);

const bitViewByteOffset = computed(() => {
  if (!selectedStruct.value || !selectedFieldId.value) {
    return undefined;
  }

  const slot = selectedStruct.value.layout.slots.find((entry) => entry.id === selectedFieldId.value);

  return slot?.offset;
});

const bitViewSlots = computed(() =>
  selectedStruct.value && bitViewByteOffset.value !== undefined
    ? bitSlotsAtRecordOffset(selectedStruct.value, bitViewByteOffset.value)
    : [],
);

const bitViewPayload = computed(() => {
  if (
    !selectedStruct.value ||
    bitViewByteOffset.value === undefined ||
    bitViewSlots.value.length === 0 ||
    !props.contents
  ) {
    return undefined;
  }

  const cell = byteCells.value.find((entry) => entry.offset === bitViewByteOffset.value);
  const base = codecStructInstanceAddress(selectedStruct.value, copyIndex.value);
  const radioAddress = base + bitViewByteOffset.value;
  const hex = cell?.hex ?? '00';
  const value = Number.parseInt(hex, 16);

  return {
    offset: bitViewByteOffset.value,
    address: radioAddress,
    byteHex: hex,
    byteValue: Number.isNaN(value) ? 0 : value,
  };
});

const addressRange = computed(() => {
  const starts = described.value.structs.map((struct) => struct.span.start);
  const ends = described.value.structs.map((struct) => struct.span.end);
  return { start: Math.min(...starts), end: Math.max(...ends) };
});

function onSearch(query: string) {
  searchQuery.value = query;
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
    <RadioDriverCodecRail
      title="Settings structs"
      :count-label="String(railRows.length)"
      search-placeholder="Struct, field, label, menu, or address"
      :struct-rows="railRows"
      :selected-struct-id="selectedStructId"
      @update:selected-struct-id="selectedStructId = $event"
      @search="onSearch"
    />

    <div class="min-h-0 flex-1 overflow-auto">
      <RadioDriverCodecAddressMap
        v-if="selectedStruct"
        :structs="described.structs"
        :selected-struct-id="selectedStruct.id"
        :selected-copy-index="copyIndex"
        caption="settings structs only · repeats drawn per instance"
        :range-start="addressRange.start"
        :range-end="addressRange.end"
        @select-struct="selectedStructId = $event"
      />

      <div v-if="selectedStruct" class="mt-3 space-y-3">
        <div>
          <h3 class="text-sm font-semibold text-highlighted">{{ selectedStruct.id }}</h3>
          <p class="font-mono text-xs text-muted">
            {{ structCopyHeaderSpan(selectedStruct, copyIndex) }}
          </p>
        </div>

        <div v-if="copySegments.length > 1" class="flex flex-wrap gap-1">
          <UButton
            v-for="segment in copySegments"
            :key="segment.index"
            size="xs"
            :color="copyIndex === segment.index ? 'primary' : 'neutral'"
            :variant="copyIndex === segment.index ? 'solid' : 'outline'"
            :label="segment.inUse ? `${segment.label} (IN USE)` : segment.label"
            @click="copyIndex = segment.index"
          />
        </div>

        <div class="flex items-center gap-2">
          <span class="text-xs text-muted">Group by</span>
          <UButton
            size="xs"
            :color="groupBy === 'offset' ? 'primary' : 'neutral'"
            :variant="groupBy === 'offset' ? 'solid' : 'outline'"
            label="Offset"
            @click="groupBy = 'offset'"
          />
          <UButton
            size="xs"
            :color="groupBy === 'menu' ? 'primary' : 'neutral'"
            :variant="groupBy === 'menu' ? 'solid' : 'outline'"
            label="Menu group"
            @click="groupBy = 'menu'"
          />
        </div>

        <RadioDriverCodecByteStrip
          title="Byte layout"
          :cells="byteCells"
          @select-offset="(offset) => { const cell = byteCells.find((entry) => entry.offset === offset); selectedFieldId = cell?.fieldId; }"
        />

        <RadioDriverCodecBitView
          v-if="bitViewPayload"
          :offset="bitViewPayload.offset"
          :address="bitViewPayload.address"
          :byte-hex="bitViewPayload.byteHex"
          :byte-value="bitViewPayload.byteValue"
          :slots="bitViewSlots"
          :selected-field-id="selectedFieldId"
          @select-field="selectedFieldId = $event"
        />

        <RadioDriverCodecFieldTable
          :rows="fieldRows"
          :selected-field-id="selectedFieldId"
          @select-field="selectedFieldId = $event"
        />
      </div>
    </div>
  </div>
</template>