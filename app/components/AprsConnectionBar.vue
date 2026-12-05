<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { useAprsCardConnection } from '~/composables/useAprsCardConnection';

const props = defineProps<{
  cardId?: string;
  model?: string;
  radioName?: string;
  tabs?: TabsItem[];
  scrolled?: boolean;
  hostNotice?: string;
  /** Overrides the default APRS COM status line (Packet tab uses KISS · callsign · frames). */
  status?: string;
}>();

const tab = defineModel<string>('tab');

const aprs = useAprsCardConnection(
  () => props.cardId,
  () => props.model,
  () => props.radioName,
  { hostNotice: () => props.hostNotice },
);
</script>

<template>
  <RadioTabToolbar
    v-model:tab="tab"
    :status="status ?? aprs.statusLine"
    :help="aprs.headerHelp"
    :tabs="tabs"
    :scrolled="scrolled"
  >
    <template #status>
      <p class="min-w-0 truncate text-sm font-medium text-highlighted" aria-live="polite">
        {{ status ?? aprs.statusLine }}
        <NuxtLink
          v-if="!aprs.connection.open"
          to="/preferences?section=radios"
          class="text-primary underline"
        >Edit in Preferences</NuxtLink>
      </p>
    </template>
    <template #actions>
      <UTooltip v-if="aprs.showRetryDetection" text="Retry detection">
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-refresh-cw"
          label="Retry detection"
          aria-label="Retry detection"
          :disabled="aprs.retryDetectionDisabled"
          @click="aprs.onRetryDetection"
        />
      </UTooltip>
    </template>
  </RadioTabToolbar>
</template>