<script setup lang="ts">
const { zone, clock, setZone, setClock } = useTimeDisplay();

const zoneItems = [
  { label: 'Local', value: 'local' as const },
  { label: 'UTC', value: 'utc' as const },
];

const clockItems = [
  { label: '12-hour', value: '12h' as const },
  { label: '24-hour', value: '24h' as const },
];

function onZoneChange(value: unknown): void {
  commitRequiredToggleGroupValue(value, setZone);
}

function onClockChange(value: unknown): void {
  commitRequiredToggleGroupValue(value, setClock);
}
</script>

<template>
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col px-4 py-3">
        <div class="flex items-center justify-between gap-3">
          <p class="min-w-0 text-sm font-medium text-highlighted">Times</p>
          <UToggleGroup
            :model-value="zone"
            attached
            color="neutral"
            variant="outline"
            active-variant="subtle"
            :items="zoneItems"
            aria-label="Times"
            class="shrink-0"
            @update:model-value="onZoneChange"
          />
        </div>
        <p class="mt-2 text-xs text-muted">
          Show times in your computer's time zone or in UTC. Every time shows its zone.
        </p>
      </div>
    </div>

    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col px-4 py-3">
        <div class="flex items-center justify-between gap-3">
          <p class="min-w-0 text-sm font-medium text-highlighted">Clock style</p>
          <UToggleGroup
            :model-value="clock"
            attached
            color="neutral"
            variant="outline"
            active-variant="subtle"
            :items="clockItems"
            aria-label="Clock style"
            class="shrink-0"
            @update:model-value="onClockChange"
          />
        </div>
        <p class="mt-2 text-xs text-muted">24-hour or 12-hour clock for every time in HamBench.</p>
      </div>
    </div>
  </div>
</template>
