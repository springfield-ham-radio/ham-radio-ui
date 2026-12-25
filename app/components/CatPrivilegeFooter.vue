<script setup lang="ts">
import { formatCatFrequencyMHz } from '~/utils/cat-tuning';
import { bandNameForFrequency } from '~/utils/transmit-privileges';
import type { RadioPrivilegeChoice } from '~/utils/license-people';

const props = defineProps<{
  frequencyHz: number;
  privilege?: RadioPrivilegeChoice;
}>();

const { getTransmitPrivilegeWarning } = useOperatorLicense();

const warning = computed(() => getTransmitPrivilegeWarning(props.frequencyHz, props.privilege));
const band = computed(() => bandNameForFrequency(props.frequencyHz));
const message = computed(() => {
  if (warning.value) {
    return warning.value.title;
  }

  return band.value ? `Transmit OK on ${band.value}` : 'Transmit OK';
});
</script>

<template>
  <footer class="v4-radio-surface-inset flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 text-xs" role="status">
    <p class="min-w-0">
      <span class="text-muted">Privilege check:</span>
      <span class="ms-1 font-medium" :class="warning ? 'text-warning' : 'text-success'">{{ message }}</span>
      <span class="ms-1 font-mono tabular-nums text-muted">· {{ formatCatFrequencyMHz(frequencyHz) }} MHz</span>
    </p>
    <p class="shrink-0 text-muted">PTT Guard: Hold-only · Escape cancels TX</p>
  </footer>
</template>
