<script setup lang="ts">
import type { MapSearchEntry } from '~/utils/map-quick-search';

const query = defineModel<string>({ default: '' });

defineProps<{
  results: readonly MapSearchEntry[];
  open: boolean;
}>();

const emit = defineEmits<{
  select: [entry: MapSearchEntry];
}>();

const inputRef = useTemplateRef('input');

function focusInput(): void {
  const root = inputRef.value?.$el ?? inputRef.value;
  const input = root instanceof HTMLElement ? root.querySelector('input') : undefined;
  input?.focus();
}

defineExpose({ focusInput });
</script>

<template>
  <div class="relative min-w-0 max-w-md flex-1">
    <UInput
      ref="input"
      v-model="query"
      color="neutral"
      size="sm"
      placeholder="Search callsign, repeater, or grid…"
      class="v4-map-quick-search w-full pe-9"
      aria-label="Quick search map"
      autocomplete="off"
    />
    <kbd class="v4-map-quick-search-kbd pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" aria-hidden="true">/</kbd>
    <ul
      v-if="open && results.length > 0"
      class="v4-map-quick-search-results absolute z-20 mt-1 max-h-64 w-full overflow-y-auto"
      role="listbox"
    >
      <li
        v-for="entry in results"
        :key="`${entry.kind}-${entry.id}`"
        role="option"
      >
        <button
          type="button"
          class="v4-map-quick-search-result w-full text-left"
          @click="emit('select', entry)"
        >
          <span class="font-medium">{{ entry.label }}</span>
          <span v-if="entry.sublabel" class="ms-1 text-muted">{{ entry.sublabel }}</span>
          <span v-if="!entry.plottable" class="ms-1 text-warning">(not on map)</span>
        </button>
      </li>
    </ul>
  </div>
</template>