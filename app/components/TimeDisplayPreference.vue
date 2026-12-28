<script setup lang="ts">
import { useTimeDisplay } from '~/composables/useTimeDisplay';
import { useUtcClockNow } from '~/composables/useUtcClockNow';
import { formatHeaderUtc } from '~/utils/header-utc-clock';
import { commitRequiredToggleGroupValue } from '~/utils/required-toggle-group-model';

const {
  zone,
  clock,
  headerClock,
  headerClockSeconds,
  setZone,
  setClock,
  setHeaderClock,
  setHeaderClockSeconds,
} = useTimeDisplay();

const { now } = useUtcClockNow();

const zoneItems = [
  { label: 'Local', value: 'local' as const },
  { label: 'UTC', value: 'utc' as const },
];

const clockItems = [
  { label: '12-hour', value: '12h' as const },
  { label: '24-hour', value: '24h' as const },
];

const previewDigits = computed(() => formatHeaderUtc(now.value, headerClockSeconds.value));

const secondsDescription = computed(() =>
  headerClock.value
    ? 'Show HH:MM:SS UTC instead of HH:MM UTC.'
    : 'Turn on Header UTC clock to change this. Your choice is kept.',
);

function onZoneChange(value: unknown): void {
  commitRequiredToggleGroupValue(value, setZone);
}

function onClockChange(value: unknown): void {
  commitRequiredToggleGroupValue(value, setClock);
}

function onHeaderClockSecondsChange(value: unknown): void {
  if (!headerClock.value) {
    return;
  }

  setHeaderClockSeconds(value);
}
</script>

<template>
  <div class="flex flex-col gap-4">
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

    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium text-highlighted">Header UTC clock</p>
          <p class="mt-1 text-xs text-muted">
            Show the current UTC time at the right end of the page header. Off by default.
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <div class="v4-time-pref-preview" data-test="header-clock-preview">
            <span class="v4-time-pref-preview-label">Preview</span>
            <span class="v4-time-pref-preview-digits tabular-nums">{{ previewDigits }}</span>
            <span class="v4-time-pref-preview-suffix">UTC</span>
          </div>
          <ClientOnly>
            <USwitch
              :model-value="headerClock"
              aria-label="Header UTC clock"
              @update:model-value="setHeaderClock"
            />
            <template #fallback>
              <div class="h-5 w-9 rounded-full bg-elevated" />
            </template>
          </ClientOnly>
        </div>
      </div>

      <div class="v4-time-pref-seconds-row">
        <div class="min-w-0 flex-1">
          <p class="v4-time-pref-seconds-title">Show seconds</p>
          <p class="v4-time-pref-seconds-desc">{{ secondsDescription }}</p>
        </div>
        <div
          class="v4-time-pref-seconds-switch shrink-0"
          :aria-disabled="headerClock ? undefined : 'true'"
        >
          <ClientOnly>
            <USwitch
              :model-value="headerClockSeconds"
              :aria-disabled="headerClock ? undefined : 'true'"
              aria-label="Show seconds"
              @update:model-value="onHeaderClockSecondsChange"
            />
            <template #fallback>
              <div class="h-5 w-9 rounded-full bg-elevated" />
            </template>
          </ClientOnly>
        </div>
      </div>

      <p class="px-4 pb-3 text-xs text-muted">
        Always 24-hour UTC, even if Times is Local or Clock style is 12-hour. Hidden in Settings Mode.
      </p>
    </div>
  </div>
</template>