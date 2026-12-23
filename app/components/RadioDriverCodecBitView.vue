<script setup lang="ts">
import type { CodecFieldSlot } from '~/utils/codec-display';

const props = defineProps<{
  offset: number;
  address: number;
  byteHex: string;
  byteValue: number;
  slots: readonly CodecFieldSlot[];
  selectedFieldId?: string;
}>();

const emit = defineEmits<{
  selectField: [fieldId: string];
}>();

const BIT_INDEXES = [7, 6, 5, 4, 3, 2, 1, 0];

function occupiesBit(slot: CodecFieldSlot, bit: number): boolean {
  if (slot.bitOffset === undefined || slot.bitWidth === undefined) {
    return false;
  }

  const least = slot.bitOffset - (slot.bitWidth - 1);
  return bit <= slot.bitOffset && bit >= least;
}

function bitSlot(bit: number): CodecFieldSlot | undefined {
  return props.slots.find((slot) => occupiesBit(slot, bit));
}

const binary = computed(() => props.byteValue.toString(2).padStart(8, '0'));
</script>

<template>
  <div class="rounded-lg bg-elevated p-3 ring-1 ring-default">
    <p class="text-xs font-medium text-highlighted">
      Byte +{{ offset }} · {{ address.toString(16).toUpperCase() }} · {{ byteHex }} = 0b{{ binary }}
    </p>
    <div class="mt-2 grid grid-cols-8 gap-1">
      <button
        v-for="bit in BIT_INDEXES"
        :key="bit"
        type="button"
        class="v4-driver-byte-cell rounded px-1 py-1 text-center font-mono text-[10px]"
        :class="{ 'v4-driver-byte-cell--selected': bitSlot(bit)?.id === selectedFieldId }"
        :disabled="!bitSlot(bit)"
        @click="bitSlot(bit) && emit('selectField', bitSlot(bit)!.id)"
      >
        <span class="block text-[9px] text-muted">b{{ bit }}</span>
        <span>{{ binary[7 - bit] }}</span>
        <span class="block truncate text-[9px]">{{ bitSlot(bit)?.id ?? '—' }}</span>
      </button>
    </div>
  </div>
</template>