<script setup lang="ts">
import { bandNameForFrequency } from '~/utils/transmit-privileges';
import type { RadioPrivilegeChoice } from '~/utils/license-people';

const props = defineProps<{
  frequencyHz: number;
  privilege?: RadioPrivilegeChoice;
}>();

const { getTransmitPrivilegeWarning } = useOperatorLicense();

const message = computed(() => {
  const warning = getTransmitPrivilegeWarning(props.frequencyHz, props.privilege);

  if (warning) {
    return `⚠ ${warning.title}`;
  }

  const band = bandNameForFrequency(props.frequencyHz);

  return `✓ Transmit OK${band ? ` · ${band}` : ''}`;
});
</script>

<template>
  <p class="text-xs text-muted">{{ message }}</p>
</template>