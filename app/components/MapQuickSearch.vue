<script setup lang="ts">
import type { MapSearchEntry } from '~/utils/map-quick-search';

const query = defineModel<string>({ default: '' });

const props = defineProps<{
  results: readonly MapSearchEntry[];
}>();

const emit = defineEmits<{
  select: [entry: MapSearchEntry];
}>();

const inputRef = useTemplateRef('input');
const listId = useId();
const activeIndex = ref(0);
const showResults = computed(() => query.value.trim().length > 0 && props.results.length > 0);

watch(
  () => props.results,
  () => {
    activeIndex.value = 0;
  },
);

function inputElement(): HTMLInputElement | undefined {
  const root = inputRef.value?.$el ?? inputRef.value;

  return root instanceof HTMLElement ? (root.querySelector('input') ?? undefined) : undefined;
}

function focusInput(): void {
  inputElement()?.focus();
}

function choose(entry: MapSearchEntry | undefined): void {
  if (!entry) {
    return;
  }

  emit('select', entry);
  inputElement()?.blur();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    if (query.value) {
      event.preventDefault();
      event.stopPropagation();
      query.value = '';
    } else {
      inputElement()?.blur();
    }

    return;
  }

  if (!showResults.value) {
    return;
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % props.results.length;
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + props.results.length) % props.results.length;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    choose(props.results[activeIndex.value]);
  }
}

defineExpose({ focusInput });
</script>

<template>
  <div class="relative w-64 min-w-0 max-w-full">
    <UInput
      ref="input"
      v-model="query"
      color="neutral"
      size="sm"
      icon="i-lucide-search"
      placeholder="Search callsign, repeater, or grid…"
      class="w-full"
      :ui="{ base: 'pe-8' }"
      aria-label="Search the map"
      autocomplete="off"
      role="combobox"
      :aria-expanded="showResults"
      :aria-controls="listId"
      :aria-activedescendant="showResults ? `${listId}-${activeIndex}` : undefined"
      @keydown="onKeydown"
    />
    <kbd class="v4-map-quick-search-kbd pointer-events-none absolute end-2 top-1/2 -translate-y-1/2" aria-hidden="true">/</kbd>
    <ul
      v-if="showResults"
      :id="listId"
      class="v4-map-quick-search-results absolute z-30 mt-1 max-h-72 w-full overflow-y-auto py-1"
      role="listbox"
      aria-label="Map search results"
    >
      <li
        v-for="(entry, index) in results"
        :id="`${listId}-${index}`"
        :key="`${entry.kind}-${entry.id}`"
        role="option"
        :aria-selected="index === activeIndex"
        class="v4-map-quick-search-result cursor-pointer"
        :class="index === activeIndex ? 'bg-elevated' : undefined"
        @mousedown.prevent="choose(entry)"
        @mouseenter="activeIndex = index"
      >
        <span class="font-medium">{{ entry.label }}</span>
        <span v-if="entry.sublabel" class="ms-1 text-muted">{{ entry.sublabel }}</span>
        <span v-if="!entry.plottable" class="ms-1 text-muted">· not on map</span>
      </li>
    </ul>
  </div>
</template>
