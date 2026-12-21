<script setup lang="ts">
import { bandNameForFrequency } from '~/utils/transmit-privileges';
import type { RadioPrivilegeChoice } from '~/utils/license-people';

const props = defineProps<{
  frequencyHz: number;
  privilege?: RadioPrivilegeChoice;
}>();

const { getTransmitPrivilegeWarning } = useOperatorLicense();

const warning = computed(() => getTransmitPrivilegeWarning(props.frequencyHz, props.privilege));
const message = computed(() => {
  if (warning.value) {
    return `⚠ ${warning.value.title}`;
  }

  const band = bandNameForFrequency(props.frequencyHz);

  return `✓ Transmit OK${band ? ` · ${band}` : ''}`;
});
</script>

<template>
  <p class="text-xs" :class="warning ? 'font-medium text-warning' : 'text-muted'" role="status">{{ message }}</p>
</template>
