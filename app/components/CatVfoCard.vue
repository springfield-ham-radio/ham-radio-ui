<script setup lang="ts">
import { formatFrequencyMHz, parseFrequencyMHz } from '~/utils/channel-edit';
import { catVfoRole, formatCatFrequencyMHz, nudgeFrequencyHz, type CatTuningStepHz } from '~/utils/cat-tuning';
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
  /** Matching saved channel name, offset, and tone. */
  channelHint?: string;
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
    <div class="v4-vfo-card__header flex items-center justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-1.5">
        <p class="me-1 text-sm font-semibold text-highlighted">VFO {{ vfo.label }}</p>
        <RadioStatusPill :kind="isControl ? 'ctrl' : 'rx-only'" :label="isControl ? 'TX / CTRL' : 'RX ONLY'" />
        <RadioStatusPill v-if="transmitting && isControl" kind="tx" label="TX" />
        <RadioStatusPill v-else-if="vfo.busy === true" kind="cat-active" tone="success" label="RX BUSY" />
        <RadioStatusPill v-else-if="vfo.busy === false" kind="neutral" label="Squelched" />
        <RadioStatusPill v-if="!isControl && kissListening" kind="neutral" tone="teal" label="APRS / KISS" />
      </div>
      <p v-if="channelHint ?? vfo.mode" class="min-w-0 truncate text-end text-xs text-muted tabular-nums">{{ channelHint ?? vfo.mode }}</p>
    </div>

    <div class="flex flex-wrap items-end justify-between gap-3">
      <p class="font-mono text-4xl font-semibold tracking-tight tabular-nums text-highlighted">
        {{ formatCatFrequencyMHz(vfo.frequencyHz) }}
        <span class="text-base font-medium text-muted">MHz</span>
      </p>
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
          aria-label="Frequency (MHz)"
          class="w-28 font-mono tabular-nums"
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
    </div>

    <CatSMeter :signal="vfo.signal" :busy="vfo.busy" />

    <div class="grid gap-3 sm:grid-cols-2">
      <div class="flex flex-col gap-1">
        <p class="v4-radio-micro-label">Mode</p>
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
          aria-label="Mode"
          :disabled="editorsDisabled || modes.length <= 1"
          class="w-full"
          @update:model-value="emit('mode', String($event ?? vfo.mode))"
        />
      </div>
      <div class="flex flex-col gap-1">
        <p class="v4-radio-micro-label">TX Power</p>
        <UiSegmented
          v-if="usePowerSegmented"
          :model-value="vfo.power ?? powers[0] ?? ''"
          aria-label="TX Power"
          :disabled="editorsDisabled"
          :items="powerItems"
          @update:model-value="emit('power', $event)"
        />
        <USelect
          v-else
          :model-value="vfo.power"
          :items="powerItems"
          value-key="value"
          aria-label="TX Power"
          :disabled="editorsDisabled"
          class="w-full"
          @update:model-value="emit('power', String($event ?? ''))"
        />
      </div>
    </div>

    <div class="mt-auto flex flex-wrap items-center gap-2 border-t border-default pt-3">
      <template v-if="isControl">
        <UButton
          color="error"
          :variant="transmitting ? 'solid' : 'soft'"
          :label="transmitting ? 'Transmitting' : 'Hold to transmit (PTT)'"
          icon="i-lucide-radio"
          :disabled="disabled"
          @pointerdown="onPttDown"
          @pointerup="onPttUp"
          @pointercancel="onPttUp"
        />
        <UTooltip text="CAT TX/RX keys the radio microphone, not the DATA port.">
          <RadioStatusPill kind="warning" tone="warning" label="Mic audio" tabindex="0" />
        </UTooltip>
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
        class="ms-auto"
        :color="isControl ? 'primary' : 'neutral'"
        :variant="isControl ? 'solid' : 'outline'"
        icon="i-lucide-notebook-pen"
        label="Log contact"
        :disabled="disabled"
        @click="emit('log')"
      />
    </div>
  </section>
</template>
