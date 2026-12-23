<script setup lang="ts">
import type { CodecStructView } from '~/utils/codec-display';
import { codecStructInstanceAddress, formatCodecAddress } from '~/utils/codec-display';

const props = defineProps<{
  structs: readonly CodecStructView[];
  selectedStructId?: string;
  selectedCopyIndex?: number;
  selectedChannelIndex?: number;
  channelStructIds?: readonly string[];
  caption?: string;
  rangeStart: number;
  rangeEnd: number;
}>();

const emit = defineEmits<{
  selectStruct: [structId: string];
}>();

const span = computed(() => Math.max(props.rangeEnd - props.rangeStart + 1, 1));

function percentFor(start: number, end: number): string {
  return `${((end - start + 1) / span.value) * 100}%`;
}

function offsetFor(start: number): string {
  return `${((start - props.rangeStart) / span.value) * 100}%`;
}

function structBands(struct: CodecStructView): Array<{ start: number; end: number; copy: number }> {
  const bands: Array<{ start: number; end: number; copy: number }> = [];

  for (let copy = 0; copy < struct.count; copy += 1) {
    const start = codecStructInstanceAddress(struct, copy);
    const end = start + Math.max(struct.layout.recordSize, 1) - 1;
    bands.push({ start, end, copy });
  }

  return bands;
}

function markerLabel(struct: CodecStructView, copy: number): string {
  const start = codecStructInstanceAddress(struct, copy);
  return `${struct.id} · ${formatCodecAddress(start)}`;
}
</script>

<template>
  <div>
    <p class="mb-1.5 text-xs font-medium text-muted">Address map</p>
    <div class="relative h-10 overflow-hidden rounded-lg bg-elevated ring-1 ring-default">
      <template v-for="struct in structs" :key="struct.id">
        <button
          v-for="band in structBands(struct)"
          :key="`${struct.id}-${band.copy}`"
          type="button"
          class="absolute top-1 bottom-1 rounded-sm ring-1 transition-colors"
          :class="
            struct.id === selectedStructId &&
            (selectedCopyIndex === undefined || selectedCopyIndex === band.copy) &&
            (selectedChannelIndex === undefined || selectedChannelIndex === band.copy)
              ? 'bg-primary/35 ring-primary/50'
              : 'bg-primary/15 ring-primary/20 hover:bg-primary/25'
          "
          :style="{ left: offsetFor(band.start), width: percentFor(band.start, band.end) }"
          :title="markerLabel(struct, band.copy)"
          @click="emit('selectStruct', struct.id)"
        />
      </template>
    </div>
    <p class="mt-1 flex justify-between font-mono text-[10px] text-muted">
      <span>{{ formatCodecAddress(rangeStart) }}</span>
      <span v-if="caption" class="mx-2 truncate text-center">{{ caption }}</span>
      <span>{{ formatCodecAddress(rangeEnd) }}</span>
    </p>
  </div>
</template>