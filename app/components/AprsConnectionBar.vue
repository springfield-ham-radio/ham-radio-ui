<script setup lang="ts">
import { inject } from 'vue';
import type { TabsItem } from '@nuxt/ui';
import RadioAprsConnectMode from '~/components/RadioAprsConnectMode.vue';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { aprsConnectionHeaderHelp } from '~/utils/aprs-connection';

const props = defineProps<{
  tabs?: TabsItem[];
  scrolled?: boolean;
  hostNotice?: string;
  /** Overrides the default APRS COM status line (Packet tab). */
  status?: string;
  help?: string;
  /** Show the KISS pill in the right-hand group instead of beside the tabs (Packet). */
  kissPillEnd?: boolean;
}>();

const tab = defineModel<string>('tab');
const aprs = inject(aprsCardConnectionKey, null);

const toolbarHelp = computed(() => {
  if (props.help) {
    return props.help;
  }

  if (props.hostNotice?.trim()) {
    return aprsConnectionHeaderHelp({
      statusHelp: aprs?.headerHelp,
      hostNotice: props.hostNotice,
    });
  }

  return aprs?.headerHelp;
});

const toolbarStatus = computed(() => props.status ?? aprs?.statusLine);
</script>

<template>
  <RadioTabToolbar
    v-model:tab="tab"
    :tabs="tabs"
    :scrolled="scrolled"
    :status="toolbarStatus"
    :help="toolbarHelp"
    hide-status-cluster
  >
    <template #after-tabs>
      <RadioAprsConnectMode />
      <RadioKissStatusPill v-if="!kissPillEnd" :status-line="status" :help="help" :host-notice="hostNotice" />
      <slot name="after-tabs" />
    </template>
    <template #identity>
      <slot name="identity" />
      <RadioKissStatusPill v-if="kissPillEnd" :status-line="status" :help="help" :host-notice="hostNotice" />
    </template>
  </RadioTabToolbar>
</template>
