<script setup lang="ts">
import type { CatLiveRadio } from '~/composables/useCat';
import type { CatVfo } from '~/utils/kenwood-cat-session';
import type { RadioPrivilegeChoice } from '~/utils/license-people';
import { serialPortLabel } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';

export type CatConnectionBadge = {
  label: string;
  color: 'neutral' | 'success' | 'warning' | 'error' | 'primary' | 'secondary' | 'info';
  icon: string;
  tooltip?: string;
};

const props = withDefaults(
  defineProps<{
    radio: CatLiveRadio;
    privilege?: RadioPrivilegeChoice;
    connectionBadge?: CatConnectionBadge;
    /** When false, badge and Disconnect live in RadioTabHeader (bound card). */
    showDisconnect?: boolean;
  }>(),
  {
    showDisconnect: true,
  },
);

const emit = defineEmits<{
  disconnect: [];
  frequency: [vfo: CatVfo, frequencyHz: number];
  mode: [vfo: CatVfo, mode: string];
  power: [vfo: CatVfo, power: string];
  transmit: [transmit: boolean];
  log: [vfo: CatVfo];
}>();

const portLabel = computed(() =>
  serialPortLabel(props.radio.port, readSerialPortSettings().portAliases),
);
const modes = computed(() => props.radio.status.modes);
const powers = computed(() => props.radio.status.powers);
const disabled = computed(() => props.radio.busy);
</script>

<template>
  <section class="flex flex-col gap-3 rounded-xl bg-default p-4 shadow-sm ring-1 ring-default">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="text-sm font-medium text-highlighted">{{ radio.radio.name }}</p>
        <p class="text-xs text-muted">
          {{ radio.status.radioIdentity }}
          <span v-if="radio.status.dualBand"> · dual band</span>
          · {{ portLabel }}
        </p>
      </div>
      <div
        v-if="connectionBadge || showDisconnect"
        class="flex shrink-0 flex-wrap items-center gap-2"
      >
        <UTooltip v-if="connectionBadge?.tooltip" :text="connectionBadge.tooltip">
          <UBadge
            v-if="connectionBadge"
            :label="connectionBadge.label"
            :color="connectionBadge.color"
            variant="subtle"
            :icon="connectionBadge.icon"
          />
        </UTooltip>
        <UBadge
          v-else-if="connectionBadge"
          :label="connectionBadge.label"
          :color="connectionBadge.color"
          variant="subtle"
          :icon="connectionBadge.icon"
        />
        <UButton
          v-if="showDisconnect"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-plug"
          label="Disconnect"
          :disabled="disabled"
          @click="emit('disconnect')"
        />
      </div>
    </div>

    <UAlert
      v-if="radio.error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="CAT error"
      :description="radio.error"
    />

    <div
      class="grid gap-4"
      :class="radio.status.vfos.length > 1 ? 'lg:grid-cols-2' : ''"
    >
      <CatVfoCard
        v-for="vfo in radio.status.vfos"
        :key="`${radio.port}-${vfo.band}`"
        :vfo="vfo"
        :modes="vfo.modes ?? modes"
        :powers="powers"
        :is-control="vfo.band === radio.status.controlBand"
        :transmitting="radio.status.transmitting"
        :disabled="disabled"
        :privilege="privilege"
        @frequency="emit('frequency', vfo, $event)"
        @mode="emit('mode', vfo, $event)"
        @power="emit('power', vfo, $event)"
        @transmit="emit('transmit', $event)"
        @log="emit('log', vfo)"
      />
    </div>
  </section>
</template>