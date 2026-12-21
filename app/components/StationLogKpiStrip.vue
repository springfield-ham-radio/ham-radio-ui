<script setup lang="ts">
import type { StationLogFilters, StationLogQuickFilterPill } from '~/utils/station-log-filters';
import type { StationLogSummary } from '~/utils/station-log-summary';

const props = defineProps<{
  summary: StationLogSummary;
  quickPills: StationLogQuickFilterPill[];
  filters: StationLogFilters;
}>();

const emit = defineEmits<{
  'toggle-quick-filter': [pill: StationLogQuickFilterPill];
}>();

const totals: { key: keyof Pick<StationLogSummary, 'qsoCount' | 'uniqueCalls' | 'potaCount' | 'qrzCount'>; label: string }[] = [
  { key: 'qsoCount', label: 'QSOs' },
  { key: 'uniqueCalls', label: 'Unique calls' },
  { key: 'potaCount', label: 'POTA' },
  { key: 'qrzCount', label: 'QRZ synced' },
];

function pillPressed(pill: StationLogQuickFilterPill): boolean {
  if (pill.kind === 'band') {
    return props.filters.bands.includes(pill.value);
  }

  return props.filters.modes.includes(pill.value);
}
</script>

<template>
  <div
    class="v4-log-kpi-strip flex min-h-[44px] shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4"
    data-test="station-log-kpi-strip"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
      <p v-for="total in totals" :key="total.key" class="flex items-baseline gap-1.5">
        <span class="text-sm font-semibold tabular-nums text-highlighted">{{ summary[total.key] }}</span>
        <span class="text-[11px] font-medium text-muted uppercase tracking-wide">{{ total.label }}</span>
      </p>
    </div>

    <span class="hidden h-6 w-px shrink-0 bg-border sm:inline" aria-hidden="true" />

    <div v-if="quickPills.length > 0" class="flex min-w-0 flex-wrap items-center gap-1.5">
      <span class="text-[10px] font-semibold tracking-wide text-muted uppercase">Quick filter</span>
      <UButton
        v-for="pill in quickPills"
        :key="pill.id"
        size="xs"
        color="neutral"
        :variant="pillPressed(pill) ? 'soft' : 'outline'"
        class="tabular-nums"
        :aria-pressed="pillPressed(pill)"
        :label="`${pill.label} ${pill.count}`"
        @click="emit('toggle-quick-filter', pill)"
      />
    </div>
  </div>
</template>
