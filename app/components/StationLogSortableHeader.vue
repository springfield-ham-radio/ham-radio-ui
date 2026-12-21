<script setup lang="ts">
const props = defineProps<{
  label: string;
  column: {
    toggleSorting: () => void;
    getIsSorted: () => false | 'asc' | 'desc';
  };
}>();
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center gap-0.5 text-[11px] font-semibold tracking-wide text-highlighted uppercase"
    @click="props.column.toggleSorting()"
  >
    {{ label }}
    <UIcon
      :name="props.column.getIsSorted() === 'asc' ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      class="size-3.5 text-muted"
    />
  </button>
</template>
