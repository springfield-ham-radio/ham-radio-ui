<script setup lang="ts">
import type { DriverByteCell } from '~/utils/codec-driver-view';

defineProps<{
  title: string;
  subtitle?: string;
  cells: readonly DriverByteCell[];
  legend?: boolean;
}>();

const emit = defineEmits<{
  selectOffset: [offset: number];
}>();
</script>

<template>
  <div data-test="driver-byte-strip">
    <p class="mb-1 text-[11px] font-medium text-muted">
      {{ title }}<span v-if="subtitle" class="font-mono"> · {{ subtitle }}</span>
    </p>
    <div class="flex flex-wrap gap-1.5 p-0.5">
      <button
        v-for="cell in cells"
        :key="cell.offset"
        type="button"
        class="v4-driver-byte-cell min-w-8 rounded px-1 py-0.5 text-center font-mono text-[10px] text-highlighted"
        :class="{
          'v4-driver-byte-cell--selected': cell.selected,
          'v4-driver-byte-cell--linked': cell.linked && !cell.selected,
          'v4-driver-byte-cell--reserved': cell.reserved || cell.padding,
        }"
        :aria-pressed="cell.selected"
        :title="cell.fieldIds.join(', ') || 'unmapped'"
        @click="emit('selectOffset', cell.offset)"
      >
        <span class="block text-[9px] text-muted">+{{ cell.offset }}</span>
        <span>{{ cell.hex }}</span>
      </button>
    </div>
    <RadioDriverCodecByteLegend v-if="legend" class="mt-2" />
  </div>
</template>
