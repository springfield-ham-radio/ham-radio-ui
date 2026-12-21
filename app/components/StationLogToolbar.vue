<script setup lang="ts">
import type { StationLogFilters, StationLogQrzFilter, StationLogQslFilter } from '~/utils/station-log-filters';
import { hasActiveStationLogFilters } from '~/utils/station-log-filters';

const props = defineProps<{
  bandOptions: { label: string; value: string }[];
  modeOptions: { label: string; value: string }[];
}>();

const search = defineModel<string>('search', { required: true });
const filters = defineModel<StationLogFilters>('filters', { required: true });

const emit = defineEmits<{
  clear: [];
}>();

const searchField = useTemplateRef<{ $el?: HTMLElement }>('searchField');

const selectedBands = computed({
  get: () => filters.value.bands,
  set: (bands: string[]) => {
    filters.value = { ...filters.value, bands };
  },
});

const selectedModes = computed({
  get: () => filters.value.modes,
  set: (modes: string[]) => {
    filters.value = { ...filters.value, modes };
  },
});

const qslOptions: { label: string; value: StationLogQslFilter }[] = [
  { label: 'Both sent & received', value: 'both' },
  { label: 'Sent only', value: 'sent' },
  { label: 'Received only', value: 'received' },
  { label: 'None', value: 'none' },
];

const qrzOptions: { label: string; value: StationLogQrzFilter }[] = [
  { label: 'Synced to QRZ', value: 'synced' },
  { label: 'Modified since upload', value: 'modified' },
  { label: 'Not on QRZ', value: 'none' },
];

const filtersActive = computed(() => hasActiveStationLogFilters(filters.value) || search.value.trim().length > 0);

const qslQrzMenuItems = computed(() => [
  qslOptions.map((option) => ({
    label: option.label,
    type: 'checkbox' as const,
    checked: filters.value.qsl.includes(option.value),
    onUpdateChecked(checked: boolean) {
      const next = new Set(filters.value.qsl);

      if (checked) {
        next.add(option.value);
      } else {
        next.delete(option.value);
      }

      filters.value = { ...filters.value, qsl: [...next] };
    },
    onSelect(event: Event) {
      event.preventDefault();
    },
  })),
  qrzOptions.map((option) => ({
    label: option.label,
    type: 'checkbox' as const,
    checked: filters.value.qrz.includes(option.value),
    onUpdateChecked(checked: boolean) {
      const next = new Set(filters.value.qrz);

      if (checked) {
        next.add(option.value);
      } else {
        next.delete(option.value);
      }

      filters.value = { ...filters.value, qrz: [...next] };
    },
    onSelect(event: Event) {
      event.preventDefault();
    },
  })),
]);

function focusSearchInput(): void {
  const root = searchField.value?.$el ?? searchField.value;
  const input = root instanceof HTMLElement ? root.querySelector('input') : undefined;
  input?.focus();
}

defineExpose({ focusSearchInput });
</script>

<template>
  <div class="v4-log-toolbar flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2" data-test="station-log-toolbar">
    <div class="relative w-full min-w-0 sm:w-72 sm:max-w-sm">
      <UInput
        ref="searchField"
        v-model="search"
        icon="i-lucide-search"
        placeholder="Search callsign, name, band, notes…"
        size="sm"
        class="w-full"
        :ui="{ base: 'pe-9', trailing: 'pe-1.5' }"
      >
        <template v-if="search.trim().length === 0" #trailing>
          <kbd
            class="pointer-events-none hidden rounded border border-default bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline"
            aria-hidden="true"
          >
            /
          </kbd>
        </template>
        <template v-else #trailing>
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="xs"
            square
            aria-label="Clear search"
            @click="search = ''"
          />
        </template>
      </UInput>
    </div>

    <div class="flex shrink-0 items-center gap-1.5">
      <span class="text-xs text-muted whitespace-nowrap">Band</span>
      <USelectMenu
        v-model="selectedBands"
        :items="bandOptions"
        value-key="value"
        multiple
        placeholder="All"
        color="neutral"
        size="sm"
        class="w-32 min-w-0"
        :disabled="bandOptions.length === 0"
      />
    </div>

    <div class="flex shrink-0 items-center gap-1.5">
      <span class="text-xs text-muted whitespace-nowrap">Mode</span>
      <USelectMenu
        v-model="selectedModes"
        :items="modeOptions"
        value-key="value"
        multiple
        placeholder="All"
        color="neutral"
        size="sm"
        class="w-32 min-w-0"
        :disabled="modeOptions.length === 0"
      />
    </div>

    <UDropdownMenu :items="qslQrzMenuItems" :content="{ align: 'start' }">
      <UButton
        label="QSL / QRZ"
        color="neutral"
        variant="outline"
        size="sm"
        trailing-icon="i-lucide-chevron-down"
      />
    </UDropdownMenu>

    <UButton
      size="sm"
      color="neutral"
      :variant="filters.potaOnly ? 'soft' : 'outline'"
      label="POTA only"
      :aria-pressed="filters.potaOnly"
      @click="filters = { ...filters, potaOnly: !filters.potaOnly }"
    />

    <UButton
      v-if="filtersActive"
      size="sm"
      color="neutral"
      variant="outline"
      icon="i-lucide-x"
      label="Clear"
      @click="emit('clear')"
    />

    <div class="ml-auto flex shrink-0 items-center gap-1.5">
      <slot name="trailing" />
    </div>
  </div>
</template>