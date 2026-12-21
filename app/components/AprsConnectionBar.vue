<script setup lang="ts">
import { computed, inject } from 'vue';
import type { TabsItem } from '@nuxt/ui';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { aprsConnectionHeaderHelp } from '~/utils/aprs-connection';

const props = defineProps<{
  tabs?: TabsItem[];
  scrolled?: boolean;
  hostNotice?: string;
  /** Overrides the default APRS COM status line (Packet tab uses KISS · callsign · frames). */
  status?: string;
}>();

const tab = defineModel<string>('tab');

const aprs = inject(aprsCardConnectionKey);
if (!aprs) {
  throw new Error('AprsConnectionBar requires aprsCardConnection from RadioCard');
}

const toolbarHelp = computed(() =>
  aprsConnectionHeaderHelp({
    statusHelp: aprs.headerHelp,
    hostNotice: props.hostNotice,
  }),
);
</script>

<template>
  <RadioTabToolbar
    v-model:tab="tab"
    :status="status ?? aprs.statusLine"
    :help="toolbarHelp"
    :tabs="tabs"
    :scrolled="scrolled"
  >
    <template #identity>
      <slot name="identity" />
    </template>

    <template #status>
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <p class="min-w-0 flex-1 truncate text-sm font-medium text-highlighted" aria-live="polite">
          {{ status ?? aprs.statusLine }}
          <NuxtLink
            v-if="!aprs.connection.open"
            to="/preferences?section=radios"
            class="text-primary underline"
          >Edit in Preferences</NuxtLink>
        </p>
        <UTooltip v-if="aprs.connection.open && aprs.showRetryDetection" text="Retry detection">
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
      </div>
    </template>
  </RadioTabToolbar>
</template>
