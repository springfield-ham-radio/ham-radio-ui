<script setup lang="ts">
import type { RadioMemoryConfig, RadioMemoryMap, RadioSettings } from '@springfield/ham-radio-api';
import { describeMemoryMap, codecStructInstanceAddress, formatCodecAddress } from '~/utils/codec-display';
import {
  buildChannelRailRows,
  buildGoToItems,
  channelBindingsDecoded,
  channelRecordFieldRows,
  channelSummaryFromProgram,
  recordByteCells,
  searchDriverCodec,
} from '~/utils/codec-driver-view';

const props = defineProps<{
  memoryMap: RadioMemoryMap;
  decoded?: RadioSettings;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
}>();

const described = computed(() => describeMemoryMap(props.memoryMap));
const channels = computed(() => channelBindingsDecoded(props.memoryMap, props.decoded));
const usedOnly = ref(true);
const recordIndex = ref(1);
const selectedFieldId = ref<string>();

const railRows = computed(() => buildChannelRailRows(props.memoryMap, channels.value, usedOnly.value, props.decoded));
const goToItems = computed(() => buildGoToItems(props.memoryMap, channels.value));
const fieldRows = computed(() =>
  channelRecordFieldRows({
    memoryMap: props.memoryMap,
    index: recordIndex.value,
    decoded: props.decoded,
    contents: props.contents,
    memoryConfig: props.memoryConfig,
    selectedFieldId: selectedFieldId.value,
  }),
);

const summary = computed(() => channelSummaryFromProgram(props.memoryMap, channels.value, recordIndex.value));

const channelStructs = computed(() =>
  described.value.structs.filter((struct) => struct.role === 'records' || struct.role === 'flags' || struct.role === 'names'),
);

function byteStrip(structId: string) {
  const struct = described.value.structs.find((entry) => entry.id === structId);

  if (!struct) {
    return [];
  }

  return recordByteCells({
    struct,
    copyIndex: recordIndex.value,
    contents: props.contents,
    memoryConfig: props.memoryConfig,
    selectedFieldId: selectedFieldId.value,
  });
}

const selectedEntry = computed(() => channels.value.find((entry) => entry.channelNumber === recordIndex.value));
const selectedName = computed(() => {
  const channel = selectedEntry.value?.radioChannel;
  return channel && typeof channel !== 'string' ? channel.name : '';
});

const addressSubtitle = computed(() => {
  const bindings = props.memoryMap.channelBindings;
  if (!bindings) {
    return '';
  }

  const parts = [
    bindings.records,
    bindings.extras,
    bindings.names,
  ]
    .filter(Boolean)
    .map((structId) => {
      const struct = described.value.structs.find((entry) => entry.id === structId);
      if (!struct) {
        return '';
      }

      const address = formatCodecAddress(codecStructInstanceAddress(struct, recordIndex.value));
      return `${structId} ${address}`;
    })
    .filter(Boolean);

  return `${parts.join(' · ')} · record index ${recordIndex.value}`;
});

function onByteSelect(structId: string, offset: number) {
  const struct = described.value.structs.find((entry) => entry.id === structId);
  const slot = struct?.layout.slots.find((entry) => {
    if (entry.bitWidth !== undefined) {
      return entry.offset === offset;
    }

    return offset >= entry.offset && offset < entry.offset + entry.size;
  });

  selectedFieldId.value = slot?.id;
}

function onSearch(query: string) {
  const hit = searchDriverCodec({ memoryMap: props.memoryMap, view: described.value, query })[0];

  if (!hit || hit.copyIndex === undefined) {
    return;
  }

  recordIndex.value = hit.copyIndex;
  selectedFieldId.value = hit.fieldId;
}
</script>

<template>
  <div class="flex min-h-0 flex-1 gap-3 overflow-hidden" data-test="driver-channels-map">
    <div class="flex min-h-0 shrink-0 flex-col gap-3">
      <RadioDriverCodecRail
        title="Channel structs"
        :count-label="String(channelStructs.length)"
        search-placeholder="Struct or address"
        :struct-rows="channelStructs.map((struct) => ({
          id: struct.id,
          seek: struct.seek,
          seekLabel: formatCodecAddress(struct.seek),
          summary: `${struct.count}×${struct.layout.recordSize} B`,
          roleLabel: struct.role,
        }))"
      />
      <RadioDriverCodecRail
        title="Records"
        :count-label="`${railRows.length} / ${channels.length}`"
        search-placeholder="Name, number, or address"
        :channel-rows="railRows"
        :selected-channel-index="recordIndex"
        :used-only="usedOnly"
        show-used-toggle
        :show-go-to="goToItems.length > 0"
        :go-to-items="goToItems"
        @update:selected-channel-index="recordIndex = $event"
        @update:used-only="usedOnly = $event"
        @go-to="recordIndex = $event"
        @search="onSearch"
      />
    </div>

    <div class="min-h-0 flex-1 overflow-auto">
      <RadioDriverCodecAddressMap
        :structs="channelStructs"
        :selected-channel-index="recordIndex"
        caption="channel record ticks per struct"
        :range-start="Math.min(...channelStructs.map((struct) => struct.span.start))"
        :range-end="Math.max(...channelStructs.map((struct) => struct.span.end))"
      />

      <div class="mt-3 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">
              Ch {{ String(recordIndex).padStart(3, '0') }} · {{ selectedName || 'no name' }}
            </h3>
            <p class="font-mono text-xs text-muted">{{ addressSubtitle }}</p>
          </div>
          <div class="flex items-center gap-1">
            <UButton
              icon="i-lucide-chevron-left"
              size="xs"
              color="neutral"
              variant="outline"
              aria-label="Previous channel"
              @click="recordIndex = Math.max(0, recordIndex - 1)"
            />
            <span class="min-w-16 text-center font-mono text-xs tabular-nums">{{ String(recordIndex).padStart(3, '0') }}</span>
            <UButton
              icon="i-lucide-chevron-right"
              size="xs"
              color="neutral"
              variant="outline"
              aria-label="Next channel"
              @click="recordIndex = Math.min((channels.length || 1) - 1, recordIndex + 1)"
            />
          </div>
        </div>

        <div class="grid gap-2 sm:grid-cols-3">
          <div v-for="(value, key) in summary" :key="key" class="rounded-lg bg-elevated px-2 py-1.5 text-xs ring-1 ring-default">
            <p class="text-muted">{{ key }}</p>
            <p class="font-medium text-highlighted">{{ value }}</p>
          </div>
        </div>

        <div class="grid gap-3 lg:grid-cols-3">
          <RadioDriverCodecByteStrip
            v-for="struct in channelStructs"
            :key="struct.id"
            :title="`${struct.id} (${struct.layout.recordSize} B)`"
            :cells="byteStrip(struct.id)"
            @select-offset="(offset) => onByteSelect(struct.id, offset)"
          />
        </div>

        <RadioDriverCodecFieldTable
          :rows="fieldRows"
          :selected-field-id="selectedFieldId"
          group-sections
          @select-field="selectedFieldId = $event"
        />
      </div>
    </div>
  </div>
</template>