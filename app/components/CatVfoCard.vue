<script setup lang="ts">
import { inject } from 'vue';
import { formatFrequencyMHz, parseFrequencyMHz } from '~/utils/channel-edit';
import { catVfoRole, nudgeFrequencyHz, type CatTuningStepHz } from '~/utils/cat-tuning';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import type { CatVfo } from '~/utils/kenwood-cat-session';
import type { RadioPrivilegeChoice } from '~/utils/license-people';

const props = defineProps<{
  vfo: CatVfo;
  modes: string[];
  powers: string[];
  controlBand: 0 | 1;
  transmitting: boolean;
  disabled: boolean;
  privilege?: RadioPrivilegeChoice;
  bandControlSupported: boolean;
  kissListening?: boolean;
}>();

const stepHz = defineModel<CatTuningStepHz>('stepHz', { required: true });

const emit = defineEmits<{
  frequency: [frequencyHz: number];
  mode: [mode: string];
  power: [power: string];
  transmit: [transmit: boolean];
  log: [];
  setControl: [];
  focusBand: [band: 0 | 1 | undefined];
}>();

const role = computed(() => catVfoRole(props.vfo, props.controlBand));
const isControl = computed(() => role.value === 'ctrl');
const frequencyDraft = ref(formatFrequencyMHz(props.vfo.frequencyHz));
const frequencyDirty = ref(false);
const editorsDisabled = computed(() => props.disabled || props.vfo.readOnly === true);

const aprsCard = inject(aprsCardConnectionKey, null);

const modeItems = computed(() => props.modes.map((mode) => ({ label: mode, value: mode })));
const powerItems = computed(() => props.powers.map((power) => ({ label: power, value: power })));
const useModeSegmented = computed(() => props.modes.length > 0 && props.modes.length <= 4);
const usePowerSegmented = computed(() => props.powers.length > 0 && props.powers.length <= 4);

watch(
  () => props.vfo.frequencyHz,
  (frequencyHz) => {
    if (!frequencyDirty.value) {
      frequencyDraft.value = formatFrequencyMHz(frequencyHz);
    }
  },
);

function applyFrequency(): void {
  const frequencyHz = parseFrequencyMHz(frequencyDraft.value);

  if (frequencyHz === undefined) {
    frequencyDraft.value = formatFrequencyMHz(props.vfo.frequencyHz);
    frequencyDirty.value = false;
    return;
  }

  frequencyDirty.value = false;
  emit('frequency', frequencyHz);
}

function onFocusOut(event: FocusEvent): void {
  const card = event.currentTarget;
  const next = event.relatedTarget;

  if (card instanceof HTMLElement && next instanceof Node && card.contains(next)) {
    return;
  }

  emit('focusBand', undefined);
}

function nudge(direction: -1 | 1): void {
  emit('frequency', nudgeFrequencyHz(props.vfo.frequencyHz, props.stepHz, direction));
}

function onPttDown(event: PointerEvent): void {
  if (!isControl.value) {
    return;
  }

  const target = event.currentTarget;

  if (target instanceof HTMLElement) {
    target.setPointerCapture(event.pointerId);
  }

  emit('transmit', true);
}

function onPttUp(): void {
  if (!isControl.value) {
    return;
  }

  emit('transmit', false);
}
</script>

<template>
  <section
    class="v4-vfo-card"
    :class="isControl ? 'v4-vfo-card--ctrl' : undefined"
    tabindex="0"
    :data-vfo-band="vfo.band"
    :aria-label="`VFO ${vfo.label}`"
    @focusin="emit('focusBand', vfo.band)"
    @focusout="onFocusOut"
  >
    <div class="v4-vfo-card__header flex items-start justify-between gap-2">
      <div>
        <p class="text-xs font-medium tracking-wide text-muted uppercase">VFO {{ vfo.label }}</p>
        <p class="mt-1 font-mono text-3xl font-semibold tabular-nums text-highlighted">
          {{ formatFrequencyMHz(vfo.frequencyHz) }}
          <span class="text-base font-medium text-muted">MHz</span>
        </p>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-1.5">
        <RadioStatusPill v-if="vfo.busy === false" kind="neutral" label="Squelched" />
        <RadioStatusPill v-if="transmitting" kind="tx" label="TX" />
        <RadioKissStatusPill v-if="isControl && aprsCard && kissListening" />
        <RadioStatusPill :kind="isControl ? 'ctrl' : 'rx-only'" :label="isControl ? 'TX / CTRL' : 'RX ONLY'" />
      </div>
    </div>

    <CatSMeter :signal="vfo.signal" :busy="vfo.busy" />

    <div class="flex flex-wrap items-end gap-2">
      <UFormField label="Frequency (MHz)" class="min-w-[10rem] flex-1">
        <div class="flex items-center gap-1">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-minus"
            aria-label="Step frequency down"
            :disabled="editorsDisabled"
            @click="nudge(-1)"
          />
          <UInput
            v-model="frequencyDraft"
            inputmode="decimal"
            class="w-full min-w-0 font-mono tabular-nums"
            :disabled="editorsDisabled"
            @update:model-value="frequencyDirty = true"
            @blur="applyFrequency"
            @keydown.enter="applyFrequency"
          />
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-plus"
            aria-label="Step frequency up"
            :disabled="editorsDisabled"
            @click="nudge(1)"
          />
        </div>
      </UFormField>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField label="Mode">
        <UiSegmented
          v-if="useModeSegmented"
          :model-value="vfo.mode"
          aria-label="Mode"
          :disabled="editorsDisabled"
          :items="modeItems"
          @update:model-value="emit('mode', $event)"
        />
        <USelect
          v-else
          :model-value="vfo.mode"
          :items="modes"
          :disabled="editorsDisabled || modes.length <= 1"
          class="w-full"
          @update:model-value="emit('mode', String($event ?? vfo.mode))"
        />
      </UFormField>
      <UFormField label="Power">
        <UiSegmented
          v-if="usePowerSegmented"
          :model-value="vfo.power ?? powers[0] ?? ''"
          aria-label="Power"
          :disabled="editorsDisabled"
          :items="powerItems"
          @update:model-value="emit('power', $event)"
        />
        <USelect
          v-else
          :model-value="vfo.power"
          :items="powerItems"
          value-key="value"
          :disabled="editorsDisabled"
          class="w-full"
          @update:model-value="emit('power', String($event ?? ''))"
        />
      </UFormField>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <template v-if="isControl">
        <UTooltip text="CAT TX/RX keys the radio microphone, not the DATA port.">
          <RadioStatusPill kind="warning" label="Mic audio" tabindex="0" />
        </UTooltip>
        <UButton
          :color="transmitting ? 'error' : 'neutral'"
          :variant="transmitting ? 'solid' : 'outline'"
          :label="transmitting ? 'Transmitting' : 'Hold to transmit (PTT)'"
          icon="i-lucide-radio"
          :disabled="disabled"
          @pointerdown="onPttDown"
          @pointerup="onPttUp"
          @pointercancel="onPttUp"
        />
      </template>
      <UButton
        v-else-if="bandControlSupported"
        color="neutral"
        variant="outline"
        icon="i-lucide-arrow-up"
        :label="`Set VFO ${vfo.label} as TX / CTRL`"
        :disabled="disabled"
        @click="emit('setControl')"
      />
      <UButton
        color="primary"
        variant="outline"
        icon="i-lucide-notebook-pen"
        label="Log contact"
        :disabled="disabled"
        @click="emit('log')"
      />
    </div>
  </section>
</template>
