<script setup lang="ts">
import type { CatLiveRadio } from '~/composables/useCat';
import { catVfoChannelHint, type CatTuningStepHz } from '~/utils/cat-tuning';
import type { CatVfo } from '~/utils/kenwood-cat-session';
import type { SavedChannel } from '~/utils/saved-channels-db';
import type { RadioPrivilegeChoice } from '~/utils/license-people';

const stepHz = defineModel<CatTuningStepHz>('stepHz', { required: true });

defineProps<{
  radio: CatLiveRadio;
  privilege?: RadioPrivilegeChoice;
  bandControlSupported: boolean;
  channels?: readonly SavedChannel[];
  kissListening?: boolean;
}>();

const emit = defineEmits<{
  frequency: [vfo: CatVfo, frequencyHz: number];
  mode: [vfo: CatVfo, mode: string];
  power: [vfo: CatVfo, power: string];
  transmit: [transmit: boolean];
  log: [vfo: CatVfo];
  setControl: [band: 0 | 1];
  focusBand: [band: 0 | 1 | undefined];
}>();
</script>

<template>
  <section class="flex flex-col gap-3">
    <UAlert
      v-if="radio.error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="CAT error"
      :description="radio.error"
    />

    <div class="grid gap-4" :class="radio.status.vfos.length > 1 ? 'lg:grid-cols-2' : ''">
      <CatVfoCard
        v-for="vfo in radio.status.vfos"
        :key="`${radio.port}-${vfo.band}`"
        v-model:step-hz="stepHz"
        :kiss-listening="kissListening"
        :vfo="vfo"
        :channel-hint="catVfoChannelHint(vfo, channels ?? [])"
        :modes="vfo.modes ?? radio.status.modes"
        :powers="radio.status.powers"
        :control-band="radio.status.controlBand"
        :transmitting="radio.status.transmitting"
        :disabled="radio.busy"
        :privilege="privilege"
        :band-control-supported="bandControlSupported"
        @frequency="emit('frequency', vfo, $event)"
        @mode="emit('mode', vfo, $event)"
        @power="emit('power', vfo, $event)"
        @transmit="emit('transmit', $event)"
        @log="emit('log', vfo)"
        @set-control="emit('setControl', vfo.band)"
        @focus-band="emit('focusBand', $event)"
      />
    </div>
  </section>
</template>
