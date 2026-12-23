<script setup lang="ts">
import type { CodecFieldSlot } from '~/utils/codec-display';
import { formatCodecAddress } from '~/utils/codec-display';
import { formatSlotOffsetLabel } from '~/utils/codec-driver-view';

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
const binaryGrouped = computed(() => `${binary.value.slice(0, 4)} ${binary.value.slice(4)}`);

function slotBits(slot: CodecFieldSlot): string {
  if (slot.bitOffset === undefined || slot.bitWidth === undefined) {
    return '';
  }

  const start = 7 - slot.bitOffset;
  return binary.value.slice(start, start + slot.bitWidth);
}
</script>

<template>
  <div class="rounded-lg bg-elevated p-3 ring-1 ring-default" data-test="driver-bit-view">
    <p class="font-mono text-xs font-medium text-highlighted tabular-nums">
      Byte +{{ offset }} · {{ formatCodecAddress(address) }} · 0x{{ byteHex }} = 0b{{ binaryGrouped }}
    </p>
    <div class="mt-2 grid grid-cols-8 gap-1.5 p-0.5">
      <button
        v-for="bit in BIT_INDEXES"
        :key="bit"
        type="button"
        class="v4-driver-byte-cell rounded px-1 py-1 text-center font-mono text-[10px] text-highlighted"
        :class="{
          'v4-driver-byte-cell--selected': bitSlot(bit) !== undefined && bitSlot(bit)?.id === selectedFieldId,
          'v4-driver-byte-cell--reserved': !bitSlot(bit) || bitSlot(bit)?.reserved,
        }"
        :disabled="!bitSlot(bit)"
        @click="bitSlot(bit) && emit('selectField', bitSlot(bit)!.id)"
      >
        <span class="block text-[9px] text-muted">b{{ bit }}</span>
        <span class="block text-xs">{{ binary[7 - bit] }}</span>
        <span class="block truncate text-[9px]" :class="bitSlot(bit)?.reserved ? 'text-muted' : ''">
          {{ bitSlot(bit)?.id ?? '—' }}
        </span>
      </button>
    </div>
    <p class="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-muted">
      <span v-for="slot in slots" :key="slot.id">
        {{ formatSlotOffsetLabel(slot) }} {{ slot.id }} = {{ slotBits(slot) }}
      </span>
    </p>
  </div>
</template>
