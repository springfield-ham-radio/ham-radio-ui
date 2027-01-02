<script setup lang="ts">
import { computed, inject } from 'vue';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { aprsConnectionHeaderHelp, aprsKissStatusPill } from '~/utils/aprs-connection';

const props = defineProps<{
  /** Override one-line status (Packet toolbar). */
  statusLine?: string;
  help?: string;
  hostNotice?: string;
}>();

const aprs = inject(aprsCardConnectionKey);

const view = computed(() => {
  if (!aprs) {
    return { label: 'Offline', tone: 'neutral' as const };
  }

  return aprsKissStatusPill({
    open: aprs.connection.open,
    connecting: aprs.connecting,
    kissConfirmed: aprs.kissConfirmed,
    detectPhase: aprs.hostSnapshot?.detectPhase,
    passiveMonitor: aprs.connection.open && !aprs.kissListening,
  });
});

const statusText = computed(() => props.statusLine ?? aprs?.statusLine ?? 'APRS COM');
const helpBody = computed(() =>
  props.help
    ?? aprsConnectionHeaderHelp({
      statusHelp: aprs?.headerHelp,
      hostNotice: props.hostNotice,
    }),
);

const preferencesHref = computed(() => (aprs?.connection.open ? undefined : '/preferences?section=radios'));
</script>

<template>
  <UPopover :content="{ side: 'bottom', align: 'start' }">
    <button
      type="button"
      class="shrink-0"
      :aria-label="`APRS connection: ${view.label}. ${statusText}`"
    >
      <RadioStatusPill kind="cat-active" :label="view.label" :tone="view.tone" />
    </button>
    <template #content>
      <div class="v4-radio-popover flex w-80 flex-col gap-3 p-3 text-sm">
        <p class="v4-radio-popover__section-title">APRS COM</p>
        <p class="text-highlighted">
          {{ statusText }}
          <NuxtLink v-if="preferencesHref" :to="preferencesHref" class="text-primary underline">Edit in Preferences</NuxtLink>
        </p>
        <p v-if="helpBody" class="text-muted">{{ helpBody }}</p>
        <UButton
          v-if="aprs?.connection.open && aprs.showRetryDetection"
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-refresh-cw"
          label="Retry detection"
          :disabled="aprs.retryDetectionDisabled"
          @click="aprs.onRetryDetection()"
        />
      </div>
    </template>
  </UPopover>
</template>
