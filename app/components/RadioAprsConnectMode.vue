<script setup lang="ts">
import { inject } from 'vue';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';

const aprs = inject(aprsCardConnectionKey, null);

const visible = computed(() =>
  Boolean(aprs?.modeMenuVisible && !aprs.sessionOpen && !aprs.connecting),
);
</script>

<template>
  <USwitch
    v-if="visible && aprs"
    :model-value="aprs.selectedMode === 'passive'"
    label="Monitor only"
    class="shrink-0"
    data-test="aprs-connect-mode"
    @update:model-value="aprs.onMonitorOnly"
  />
</template>