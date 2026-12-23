<script setup lang="ts">
const props = defineProps<{
  title: string;
  cells: Array<{ offset: number; hex: string; fieldId?: string; reserved: boolean; selected: boolean }>;
}>();

const emit = defineEmits<{
  selectOffset: [offset: number];
}>();
</script>

<template>
  <div>
    <p class="mb-1 text-[11px] font-medium text-muted">{{ title }}</p>
    <div class="flex flex-wrap gap-1">
      <button
        v-for="cell in cells"
        :key="cell.offset"
        type="button"
        class="v4-driver-byte-cell rounded px-1 py-0.5 font-mono text-[10px]"
        :class="{
          'v4-driver-byte-cell--selected': cell.selected,
          'v4-driver-byte-cell--reserved': cell.reserved || cell.hex === 'FF',
        }"
        :aria-selected="cell.selected"
        @click="emit('selectOffset', cell.offset)"
      >
        <span class="block text-[9px] text-muted">+{{ cell.offset }}</span>
        <span>{{ cell.hex }}</span>
      </button>
    </div>
    <p class="mt-2 flex flex-wrap gap-3 text-[10px] text-muted">
      <span>Field byte</span>
      <span class="v4-driver-byte-cell--reserved inline-block rounded px-1">Reserved / padding</span>
      <span class="v4-driver-byte-cell v4-driver-byte-cell--selected inline-block rounded px-1">Selected field</span>
    </p>
  </div>
</template>