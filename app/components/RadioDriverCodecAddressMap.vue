<script setup lang="ts">
import type { CodecStructView } from '~/utils/codec-display';
import { codecStructInstanceAddress, formatCodecAddress } from '~/utils/codec-display';

const MAX_DRAWN_INSTANCES = 64;

const props = defineProps<{
  structs: readonly CodecStructView[];
  selectedStructId?: string;
  /** Copy index within the selected struct, or the record index ticked in every struct. */
  selectedIndex: number;
  /** Tick `selectedIndex` in every struct (channel records) instead of only the selected struct. */
  tickEvery?: boolean;
  markerLabel?: string;
  caption?: string;
}>();

const emit = defineEmits<{
  selectStruct: [structId: string];
}>();

const rangeStart = computed(() => Math.min(...props.structs.map((struct) => struct.span.start)));
const rangeEnd = computed(() => Math.max(...props.structs.map((struct) => struct.span.end)));
const span = computed(() => Math.max(rangeEnd.value - rangeStart.value + 1, 1));

function percent(value: number): number {
  return (value / span.value) * 100;
}

interface Band {
  key: string;
  structId: string;
  left: number;
  width: number;
  selected: boolean;
  title: string;
}

function instanceBand(struct: CodecStructView, index: number): { start: number; end: number } {
  const start = codecStructInstanceAddress(struct, index);
  return { start, end: start + Math.max(struct.layout.recordSize, 1) - 1 };
}

const bands = computed<Band[]>(() =>
  props.structs.flatMap((struct) => {
    const isSelectedStruct = struct.id === props.selectedStructId;

    if (struct.count > MAX_DRAWN_INSTANCES) {
      return [
        {
          key: `${struct.id}-span`,
          structId: struct.id,
          left: percent(struct.span.start - rangeStart.value),
          width: percent(struct.span.end - struct.span.start + 1),
          selected: isSelectedStruct,
          title: `${struct.id} · ${formatCodecAddress(struct.span.start)}–${formatCodecAddress(struct.span.end)}`,
        },
      ];
    }

    return Array.from({ length: struct.count }, (_, index) => {
      const band = instanceBand(struct, index);

      return {
        key: `${struct.id}-${index}`,
        structId: struct.id,
        left: percent(band.start - rangeStart.value),
        width: percent(band.end - band.start + 1),
        selected: isSelectedStruct && (props.tickEvery || index === props.selectedIndex),
        title: `${struct.id}${struct.count > 1 ? `[${index}]` : ''} · ${formatCodecAddress(band.start)}`,
      };
    });
  }),
);

const ticks = computed(() => {
  const targets = props.tickEvery
    ? props.structs
    : props.structs.filter((struct) => struct.id === props.selectedStructId);

  return targets
    .filter((struct) => props.selectedIndex >= 0 && props.selectedIndex < struct.count)
    .map((struct) => {
      const band = instanceBand(struct, props.selectedIndex);
      return { key: struct.id, left: percent(band.start - rangeStart.value), address: band.start };
    });
});

const markerLeft = computed(() => Math.min(ticks.value[0]?.left ?? 0, 80));
</script>

<template>
  <div data-test="driver-address-map">
    <p class="mb-1 text-xs font-medium text-muted">Address map</p>
    <p
      v-if="markerLabel && ticks.length > 0"
      class="relative h-4 font-mono text-[10px] whitespace-nowrap text-highlighted"
      data-test="driver-address-marker"
    >
      <span class="absolute" :style="{ left: `${markerLeft}%` }">▾ {{ markerLabel }}</span>
    </p>
    <div class="relative h-10 overflow-hidden rounded-lg bg-elevated ring-1 ring-default">
      <button
        v-for="band in bands"
        :key="band.key"
        type="button"
        class="absolute top-1 bottom-1 rounded-sm ring-1 transition-colors"
        :class="band.selected ? 'bg-primary/40 ring-primary' : 'bg-primary/15 ring-primary/25 hover:bg-primary/25'"
        :style="{ left: `${band.left}%`, width: `max(${band.width}%, 2px)` }"
        :title="band.title"
        :aria-label="band.title"
        @click="emit('selectStruct', band.structId)"
      />
      <span
        v-for="tick in ticks"
        :key="`tick-${tick.key}`"
        class="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-primary"
        :style="{ left: `${tick.left}%` }"
        :title="formatCodecAddress(tick.address)"
      />
    </div>
    <p class="mt-1 flex justify-between font-mono text-[10px] text-muted">
      <span>{{ formatCodecAddress(rangeStart) }}</span>
      <span v-if="caption" class="mx-2 truncate text-center">{{ caption }}</span>
      <span>{{ formatCodecAddress(rangeEnd) }}</span>
    </p>
  </div>
</template>
