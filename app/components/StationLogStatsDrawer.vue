<script setup lang="ts">
import type { StationLogSummary } from '~/utils/station-log-summary';

defineProps<{
  open: boolean;
  summary: StationLogSummary;
  scopedToFilters: boolean;
}>();

const emit = defineEmits<{
  'update:open': [open: boolean];
}>();
</script>

<template>
  <USlideover
    :open="open"
    title="Log statistics"
    description="Band, mode, radio, and antenna breakdown for the contacts currently in view."
    :ui="{ content: 'max-w-md' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <p v-if="scopedToFilters" class="mb-3 text-xs text-muted">Matching active filters</p>

      <div class="flex flex-col gap-4">
        <StationLogSummaryTable title="Bands" label="Band" :rows="summary.bands" />
        <StationLogSummaryTable title="Modes" label="Mode" :rows="summary.modes" />
        <StationLogSummaryTable
          title="Radios"
          label="Radio"
          :rows="summary.radios"
          :empty="summary.qsoCount === 0 ? 'No contacts' : 'None recorded'"
        />
        <StationLogSummaryTable
          title="Antennas"
          label="Antenna"
          :rows="summary.antennas"
          :empty="summary.qsoCount === 0 ? 'No contacts' : 'None recorded'"
        />
      </div>
    </template>
  </USlideover>
</template>
