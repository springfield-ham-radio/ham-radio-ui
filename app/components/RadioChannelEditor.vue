<script setup lang="ts">
import type { RadioMemoryMap, RadioProgrammedChannel, RadioSettingValue } from '@springfield/ham-radio-api';
import { RadioToneType } from '@springfield/ham-radio-api';
import {
  collectChannelMemoryMapUiFields,
  type RadioMemoryMapUiField,
} from '@springfield/ham-radio-utils';
import {
  applyChannelPatch,
  channelFieldEditor,
  channelNameMaxLength,
  channelPatchFromLibrary,
  channelRecordCapacity,
  createProgrammedChannel,
  dcsPolarityKey,
  dcsPolaritySelectItems,
  duplexFromFrequencies,
  formatFrequencyMHz,
  isActiveDcsTone,
  keyToTone,
  memoryMapSupportsInvertedDcs,
  nextAvailableChannelNumber,
  parseChannelFieldValue,
  parseFrequencyMHz,
  patchFromDuplex,
  serializeChannelFieldValue,
  toneSelectItems,
  toneToKey,
  withDcsPolarity,
  type ChannelPatch,
} from '~/utils/channel-edit';
import {
  describeChannelTones,
  rxToneMuteWarning,
  rxToneMuteWarningMessage,
} from '~/utils/channel-tone-summary';
import { settingsFieldHelp } from '~/utils/settings-field-help';
import type { PrivilegeAssessment, RadioPrivilegeChoice } from '~/utils/license-people';
import type { SavedChannel } from '~/utils/saved-channels-db';
import {
  validateChannelForRadio,
  type ChannelValidationRadio,
} from '~/utils/channel-validation';
import { isSpecialChannelIndex, memoryMapChannelDisplayLabel, memoryMapSpecialChannelLabel } from '@springfield/ham-radio-utils';

const props = defineProps<{
  open: boolean;
  channel?: RadioProgrammedChannel;
  /** When set, create mode programs an empty special slot at this index. */
  createSpecialChannelNumber?: number;
  memoryMap?: RadioMemoryMap;
  occupiedChannelNumbers?: number[];
  channelCapacity?: number;
  privilege?: RadioPrivilegeChoice;
  validationRadio?: ChannelValidationRadio;
  license?: PrivilegeAssessment;
}>();

const emit = defineEmits<{
  'update:open': [open: boolean];
  'update:channel': [patch: ChannelPatch];
  create: [channel: RadioProgrammedChannel];
  move: [toNumber: number];
}>();

const { getTransmitPrivilegeWarning } = useOperatorLicense();
const { settingsFieldsGridStyle } = useAppearanceSettings();

const name = ref('');
const receiveMHz = ref('');
const transmitMHz = ref('');
const receiveError = ref<string | undefined>();
const transmitError = ref<string | undefined>();
const draftChannel = ref<RadioProgrammedChannel | undefined>();
const slotNumber = ref(0);
const libraryPickerOpen = shallowRef(false);
const libraryFitOpen = shallowRef(false);
const pendingLibraryReplace = shallowRef<SavedChannel | undefined>();

const isCreate = computed(() => props.channel === undefined);
const occupiedSlots = computed(() => new Set(props.occupiedChannelNumbers ?? []));
const targetChannelNumber = computed(() => props.channel?.channelNumber ?? props.createSpecialChannelNumber);
const isSpecialChannel = computed(() =>
  targetChannelNumber.value !== undefined && isSpecialChannelIndex(props.memoryMap, targetChannelNumber.value),
);
const slotLocked = computed(() => isSpecialChannel.value);
const capacity = computed(() =>
  isSpecialChannel.value ? channelRecordCapacity(props.memoryMap) : (props.channelCapacity ?? 0),
);
const validationOptions = computed(() => (isSpecialChannel.value ? { skipBandAndOffsetRules: true } : undefined));

const programmed = computed(() => (isCreate.value ? draftChannel.value : props.channel));

const radioChannel = computed(() => {
  if (!programmed.value || typeof programmed.value.radioChannel === 'string') {
    return undefined;
  }

  return programmed.value.radioChannel;
});

const nameMaxLength = computed(() => channelNameMaxLength(props.memoryMap));
const toneItems = toneSelectItems();
const dcsPolarityItems = computed(() => {
  const items = dcsPolaritySelectItems;

  if (memoryMapSupportsInvertedDcs(props.memoryMap)) {
    return items;
  }

  return items.map((item) => ({ ...item, disabled: item.value === 'R' }));
});

const invertedDcsSupported = computed(() => memoryMapSupportsInvertedDcs(props.memoryMap));

const tonePreview = computed(() => {
  const channel = radioChannel.value;

  if (!channel) {
    return undefined;
  }

  const receiveHz = parseFrequencyMHz(receiveMHz.value);
  const transmitHz = parseFrequencyMHz(transmitMHz.value);

  return describeChannelTones({
    receiveFrequency: receiveHz,
    transmitFrequency: transmitHz,
    receiveTone: channel.receiveTone,
    transmitTone: channel.transmitTone,
  });
});

const rxToneWarning = computed(() => {
  const channel = radioChannel.value;

  if (!channel) {
    return undefined;
  }

  const receiveHz = parseFrequencyMHz(receiveMHz.value);
  const transmitHz = parseFrequencyMHz(transmitMHz.value);

  if (receiveHz === undefined || transmitHz === undefined) {
    return undefined;
  }

  return rxToneMuteWarning({
    receiveFrequency: receiveHz,
    transmitFrequency: transmitHz,
    receiveTone: channel.receiveTone,
    transmitTone: channel.transmitTone,
  });
});
const extraFields = computed(() => (props.memoryMap ? collectChannelMemoryMapUiFields(props.memoryMap) : []));

const isUv5r = computed(() => props.memoryMap?.description?.includes('UV-5R') ?? false);

const receiveToneHelp = computed(() =>
  isUv5r.value
    ? {
        menu: 'Menu 10 · R-DCS · Menu 11 · R-CTCS',
        text: 'Tone required to open the speaker on this channel. A DCS code is menu 10. A CTCSS tone is menu 11. None leaves the squelch carrier-only.',
      }
    : undefined,
);

const transmitToneHelp = computed(() =>
  isUv5r.value
    ? {
        menu: 'Menu 12 · T-DCS · Menu 13 · T-CTCS',
        text: 'Tone sent while transmitting on this channel. A DCS code is menu 12. A CTCSS tone is menu 13. None sends carrier only.',
      }
    : undefined,
);

function extraHelp(field: RadioMemoryMapUiField) {
  return settingsFieldHelp(field);
}

const title = computed(() => {
  const label =
    targetChannelNumber.value !== undefined
      ? memoryMapSpecialChannelLabel(props.memoryMap, targetChannelNumber.value)
      : undefined;

  if (isCreate.value) {
    return label ? `Program ${label}` : 'New channel';
  }

  if (label) {
    return `Special ${label}`;
  }

  return `Channel ${memoryMapChannelDisplayLabel(props.memoryMap, props.channel?.channelNumber ?? 0)}`;
});

const slideoverOpen = computed({
  get: () => props.open,
  set: (value: boolean) => {
    if (!value && props.open) {
      commitSlotNumber();
    }

    emit('update:open', value);
  },
});

const displayOffset = computed(() => props.memoryMap?.channelBindings?.displayNumberOffset ?? 0);

const slotDisplayMax = computed(() =>
  capacity.value > 0 ? memoryMapChannelDisplayLabel(props.memoryMap, capacity.value - 1) : '0',
);

const slotRangeError = computed(() => {
  if (!Number.isInteger(slotNumber.value) || slotNumber.value < 0 || slotNumber.value >= capacity.value) {
    return capacity.value > 0
      ? `Enter a memory slot from ${memoryMapChannelDisplayLabel(props.memoryMap, 0)} to ${slotDisplayMax.value}`
      : 'This radio has no memory slots';
  }

  return undefined;
});

const slotError = computed(() => {
  if (!isCreate.value) {
    return slotRangeError.value;
  }

  if (slotRangeError.value) {
    return slotRangeError.value;
  }

  if (occupiedSlots.value.has(slotNumber.value)) {
    return `Memory slot ${memoryMapChannelDisplayLabel(props.memoryMap, slotNumber.value)} is already programmed`;
  }

  return undefined;
});

const slotHint = computed(() => {
  if (capacity.value <= 0) {
    return undefined;
  }

  const maxLabel = slotDisplayMax.value;
  const minLabel = memoryMapChannelDisplayLabel(props.memoryMap, 0);

  if (isCreate.value) {
    return `${minLabel} to ${maxLabel}`;
  }

  return `${minLabel} to ${maxLabel}. An empty slot moves this channel. An occupied slot inserts here and shifts later slots until the first gap (or is refused if memory is full).`;
});

const pendingSlotMove = ref<number | undefined>();

const canCreate = computed(() => isCreate.value && slotError.value === undefined && capacity.value > 0);

const privilegeWarning = computed(() => {
  const hz = parseFrequencyMHz(transmitMHz.value) ?? radioChannel.value?.transmitFrequency;
  return getTransmitPrivilegeWarning(hz, props.privilege);
});

watch(
  () => [props.open, props.channel?.channelNumber] as const,
  () => {
    if (!props.open) {
      libraryPickerOpen.value = false;
      return;
    }

    if (props.channel === undefined) {
      const available =
        props.createSpecialChannelNumber ??
        nextAvailableChannelNumber(props.occupiedChannelNumbers ?? [], capacity.value) ??
        0;
      draftChannel.value = createProgrammedChannel({
        channelNumber: available,
        memoryMap: props.memoryMap,
      });
      slotNumber.value = available;
      applyDraftToFields(draftChannel.value);
      return;
    }

    draftChannel.value = undefined;

    if (typeof props.channel.radioChannel === 'string') {
      return;
    }

    pendingSlotMove.value = undefined;
    slotNumber.value = props.channel.channelNumber;
    name.value = props.channel.radioChannel.name ?? '';
    receiveMHz.value = formatFrequencyMHz(props.channel.radioChannel.receiveFrequency);
    transmitMHz.value = formatFrequencyMHz(props.channel.radioChannel.transmitFrequency);
    receiveError.value = undefined;
    transmitError.value = undefined;
  },
  { immediate: true },
);

function applyDraftToFields(programmedChannel: RadioProgrammedChannel): void {
  if (typeof programmedChannel.radioChannel === 'string') {
    return;
  }

  name.value = programmedChannel.radioChannel.name ?? '';
  receiveMHz.value = formatFrequencyMHz(programmedChannel.radioChannel.receiveFrequency);
  transmitMHz.value = formatFrequencyMHz(programmedChannel.radioChannel.transmitFrequency);
  receiveError.value = undefined;
  transmitError.value = undefined;
}

function patchCurrent(patch: ChannelPatch): void {
  if (isCreate.value) {
    if (!draftChannel.value) {
      return;
    }

    draftChannel.value = applyChannelPatch(draftChannel.value, patch, { nameMaxLength: nameMaxLength.value });
    return;
  }

  emit('update:channel', patch);
}

function closeEditor(dismiss?: unknown): void {
  commitSlotNumber();
  emit('update:open', false);

  if (typeof dismiss === 'function') {
    dismiss();
  }
}

function updateSlotNumber(value: number | undefined | null): void {
  if (value === undefined || value === null) {
    return;
  }

  const index = value - displayOffset.value;
  slotNumber.value = index;

  if (pendingSlotMove.value !== undefined && index !== pendingSlotMove.value) {
    pendingSlotMove.value = undefined;
  }

  if (isCreate.value && draftChannel.value) {
    draftChannel.value = {
      ...draftChannel.value,
      channelNumber: index,
    };
  }
}

function commitSlotNumber(): void {
  if (slotLocked.value || isCreate.value || props.channel === undefined) {
    return;
  }

  if (slotRangeError.value) {
    slotNumber.value = props.channel.channelNumber;
    return;
  }

  const destination = slotNumber.value;

  if (destination === props.channel.channelNumber || destination === pendingSlotMove.value) {
    return;
  }

  pendingSlotMove.value = destination;
  emit('move', destination);
}

function commitName(): void {
  if (!radioChannel.value) {
    return;
  }

  const next = nameMaxLength.value === undefined ? name.value : name.value.slice(0, nameMaxLength.value);
  name.value = next;
  const current = radioChannel.value.name ?? '';

  if (next === current) {
    return;
  }

  patchCurrent({ name: next });
}

function commitFrequency(kind: 'receive' | 'transmit'): void {
  if (!radioChannel.value) {
    return;
  }

  const field = kind === 'receive' ? receiveMHz : transmitMHz;
  const error = kind === 'receive' ? receiveError : transmitError;
  const currentHz = kind === 'receive' ? radioChannel.value.receiveFrequency : radioChannel.value.transmitFrequency;
  const parsed = parseFrequencyMHz(field.value);

  if (parsed === undefined) {
    error.value = 'Enter a frequency in MHz';
    field.value = formatFrequencyMHz(currentHz);
    return;
  }

  error.value = undefined;
  field.value = formatFrequencyMHz(parsed);

  if (parsed === currentHz) {
    return;
  }

  if (kind === 'receive') {
    patchCurrent({ receiveFrequencyHz: parsed });
    return;
  }

  patchCurrent({ transmitFrequencyHz: parsed });
}

function updateTone(kind: 'receive' | 'transmit', key: string): void {
  const current =
    kind === 'receive' ? radioChannel.value?.receiveTone : radioChannel.value?.transmitTone;
  let tone = keyToTone(key);

  if (
    tone.type === RadioToneType.DCS &&
    current?.type === RadioToneType.DCS &&
    current.polarity === 'R' &&
    invertedDcsSupported.value
  ) {
    tone = { ...tone, polarity: 'R' };
  }

  if (kind === 'receive') {
    patchCurrent({ receiveTone: tone });
    return;
  }

  patchCurrent({ transmitTone: tone });
}

function updateDcsPolarity(kind: 'receive' | 'transmit', polarity: string): void {
  const channel = radioChannel.value;

  if (!channel || polarity !== 'R' && polarity !== 'N') {
    return;
  }

  const inverted = polarity === 'R' && invertedDcsSupported.value;
  const tone =
    kind === 'receive'
      ? withDcsPolarity(channel.receiveTone, inverted)
      : withDcsPolarity(channel.transmitTone, inverted);

  if (kind === 'receive') {
    patchCurrent({ receiveTone: tone });
    return;
  }

  patchCurrent({ transmitTone: tone });
}

function extraValue(field: RadioMemoryMapUiField): RadioSettingValue | undefined {
  if (field.fieldId === 'duplex' && radioChannel.value) {
    const derived = duplexFromFrequencies(
      radioChannel.value.receiveFrequency,
      radioChannel.value.transmitFrequency,
      programmed.value?.settings,
    );

    if (derived === 'split' && !extraSelectItems(field).some((item) => item.value === 'split')) {
      const { receiveFrequency, transmitFrequency } = radioChannel.value;
      return transmitFrequency === receiveFrequency ? '' : transmitFrequency > receiveFrequency ? '+' : '-';
    }

    return derived;
  }

  return programmed.value?.settings?.[field.fieldId];
}

function extraEditor(field: RadioMemoryMapUiField) {
  return channelFieldEditor(field);
}

function extraSelectItems(field: RadioMemoryMapUiField) {
  const editor = extraEditor(field);
  return editor.kind === 'select' ? editor.items : [];
}

function extraSelectUsesToggleGroup(field: RadioMemoryMapUiField): boolean {
  const items = extraSelectItems(field);
  return items.length > 0 && items.length <= 3;
}

function updateExtraSelect(field: RadioMemoryMapUiField, value: unknown): void {
  commitRequiredToggleGroupValue(value, (next) => updateExtra(field, next));
}

function extraIntegerValue(field: RadioMemoryMapUiField): number {
  const editor = extraEditor(field);
  const raw = extraValue(field);
  const numeric = typeof raw === 'number' ? raw : 0;

  if (editor.kind === 'integer') {
    return numeric + (editor.displayOffset ?? 0);
  }

  return numeric;
}

function extraIntegerMin(field: RadioMemoryMapUiField): number | undefined {
  const editor = extraEditor(field);

  if (editor.kind !== 'integer' || editor.min === undefined) {
    return undefined;
  }

  return editor.min + (editor.displayOffset ?? 0);
}

function extraIntegerMax(field: RadioMemoryMapUiField): number | undefined {
  const editor = extraEditor(field);

  if (editor.kind !== 'integer' || editor.max === undefined) {
    return undefined;
  }

  return editor.max + (editor.displayOffset ?? 0);
}

function updateExtra(field: RadioMemoryMapUiField, value: string | number | boolean | undefined): void {
  if (value === undefined) {
    return;
  }

  if (field.fieldId === 'duplex' && radioChannel.value) {
    const patch = patchFromDuplex(radioChannel.value.receiveFrequency, radioChannel.value.transmitFrequency, String(value));

    if (patch.transmitFrequencyHz !== undefined) {
      transmitMHz.value = formatFrequencyMHz(patch.transmitFrequencyHz);
      transmitError.value = undefined;
    }

    patchCurrent(patch);
    return;
  }

  patchCurrent({
    settings: {
      [field.fieldId]: parseChannelFieldValue(field, value),
    },
  });
}

function applyLibraryChannelNow(source: SavedChannel): void {
  const patch = channelPatchFromLibrary(source);
  const nextName = nameMaxLength.value === undefined ? (patch.name ?? '') : (patch.name ?? '').slice(0, nameMaxLength.value);

  name.value = nextName;
  receiveMHz.value = formatFrequencyMHz(patch.receiveFrequencyHz);
  transmitMHz.value = formatFrequencyMHz(patch.transmitFrequencyHz);
  receiveError.value = undefined;
  transmitError.value = undefined;
  patchCurrent({
    ...patch,
    name: nextName,
  });
}

function applyLibraryChannel(source: SavedChannel): void {
  const slotNumber = props.channel?.channelNumber;

  if (props.validationRadio && slotNumber !== undefined) {
    const findings = validateChannelForRadio(source, props.validationRadio, props.license, validationOptions.value);

    if (findings.length > 0) {
      pendingLibraryReplace.value = source;
      libraryFitOpen.value = true;
      return;
    }
  }

  applyLibraryChannelNow(source);
}

function confirmLibraryReplace(mode: 'all' | 'valid-only'): void {
  const source = pendingLibraryReplace.value;
  const slotNumber = props.channel?.channelNumber;
  libraryFitOpen.value = false;
  pendingLibraryReplace.value = undefined;

  if (!source || slotNumber === undefined) {
    return;
  }

  if (mode === 'valid-only' && props.validationRadio) {
    const findings = validateChannelForRadio(source, props.validationRadio, props.license, validationOptions.value);

    if (findings.some((finding) => finding.level === 'error')) {
      return;
    }
  }

  applyLibraryChannelNow(source);
}

function submitCreate(): void {
  if (!draftChannel.value || typeof draftChannel.value.radioChannel === 'string') {
    return;
  }

  const receiveHz = parseFrequencyMHz(receiveMHz.value);
  const transmitHz = parseFrequencyMHz(transmitMHz.value);

  receiveError.value = receiveHz === undefined ? 'Enter a frequency in MHz' : undefined;
  transmitError.value = transmitHz === undefined ? 'Enter a frequency in MHz' : undefined;

  if (receiveHz === undefined || transmitHz === undefined || slotError.value) {
    return;
  }

  const nextName = nameMaxLength.value === undefined ? name.value : name.value.slice(0, nameMaxLength.value);
  const programmedChannel = applyChannelPatch(
    {
      ...draftChannel.value,
      channelNumber: slotNumber.value,
    },
    {
      name: nextName,
      receiveFrequencyHz: receiveHz,
      transmitFrequencyHz: transmitHz,
    },
    { nameMaxLength: nameMaxLength.value },
  );

  emit('create', programmedChannel);
  closeEditor();
}
</script>

<template>
  <USlideover
    v-model:open="slideoverOpen"
    :title="title"
    :description="isCreate ? 'Add a memory channel to the loaded radio image.' : radioChannel?.name || 'Memory channel'"
    :ui="{ content: 'max-w-md' }"
  >
    <template #body>
      <div v-if="radioChannel" class="space-y-4">
        <UAlert
          v-if="privilegeWarning"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="privilegeWarning.title"
          :description="privilegeWarning.detail"
        />

        <UFormField
          label="Memory slot"
          :error="slotError"
          :hint="slotHint"
        >
          <UInputNumber
            v-if="!slotLocked"
            :model-value="slotNumber + displayOffset"
            :min="displayOffset"
            :max="displayOffset + Math.max(capacity - 1, 0)"
            class="w-full"
            @update:model-value="updateSlotNumber"
            @blur="commitSlotNumber"
            @keydown.enter="commitSlotNumber"
          />
          <UInput
            v-else
            :model-value="memoryMapSpecialChannelLabel(props.memoryMap, slotNumber) ?? String(slotNumber)"
            disabled
            class="w-full"
          />
        </UFormField>

        <UFormField label="Name" :hint="nameMaxLength ? `${nameMaxLength} characters` : undefined">
          <UInput
            v-model="name"
            :maxlength="nameMaxLength"
            class="w-full"
            @blur="commitName"
            @keydown.enter="commitName"
          />
        </UFormField>

        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="Receive (MHz)" :error="receiveError" required>
            <UInput
              v-model="receiveMHz"
              inputmode="decimal"
              class="w-full tabular-nums"
              @blur="commitFrequency('receive')"
              @keydown.enter="commitFrequency('receive')"
            />
          </UFormField>

          <UFormField label="Transmit (MHz)" :error="transmitError" required>
            <UInput
              v-model="transmitMHz"
              inputmode="decimal"
              class="w-full tabular-nums"
              @blur="commitFrequency('transmit')"
              @keydown.enter="commitFrequency('transmit')"
            />
          </UFormField>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="space-y-2">
            <UFormField label="RX Tone" :ui="receiveToneHelp ? { labelWrapper: 'justify-start' } : undefined">
              <template v-if="receiveToneHelp" #hint>
                <HelpTooltip :menu="receiveToneHelp.menu" :text="receiveToneHelp.text" />
              </template>
              <USelect
                :model-value="toneToKey(radioChannel.receiveTone)"
                :items="toneItems"
                class="w-full"
                @update:model-value="updateTone('receive', String($event))"
              />
            </UFormField>
            <UToggleGroup
              v-if="isActiveDcsTone(radioChannel.receiveTone)"
              :model-value="dcsPolarityKey(radioChannel.receiveTone)"
              attached
              color="neutral"
              variant="outline"
              active-variant="subtle"
              :items="dcsPolarityItems"
              size="xs"
              class="w-full"
              @update:model-value="updateDcsPolarity('receive', String($event))"
            />
          </div>

          <div class="space-y-2">
            <UFormField label="TX Tone" :ui="transmitToneHelp ? { labelWrapper: 'justify-start' } : undefined">
              <template v-if="transmitToneHelp" #hint>
                <HelpTooltip :menu="transmitToneHelp.menu" :text="transmitToneHelp.text" />
              </template>
              <USelect
                :model-value="toneToKey(radioChannel.transmitTone)"
                :items="toneItems"
                class="w-full"
                @update:model-value="updateTone('transmit', String($event))"
              />
            </UFormField>
            <UToggleGroup
              v-if="isActiveDcsTone(radioChannel.transmitTone)"
              :model-value="dcsPolarityKey(radioChannel.transmitTone)"
              attached
              color="neutral"
              variant="outline"
              active-variant="subtle"
              :items="dcsPolarityItems"
              size="xs"
              class="w-full"
              @update:model-value="updateDcsPolarity('transmit', String($event))"
            />
          </div>
        </div>

        <p v-if="tonePreview" class="text-xs text-muted">
          {{ tonePreview }}
        </p>

        <UAlert
          v-if="rxToneWarning"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :description="rxToneMuteWarningMessage(rxToneWarning)"
        />

        <div v-if="extraFields.length > 0" class="settings-fields-grid" :style="settingsFieldsGridStyle">
          <UFormField
            v-for="field in extraFields"
            :key="field.fieldId"
            :label="field.ui.label"
            :ui="extraHelp(field) ? { labelWrapper: 'justify-start' } : undefined"
          >
            <template v-if="extraHelp(field)" #hint>
              <HelpTooltip
                :menu="extraHelp(field)?.menuLabel"
                :text="extraHelp(field)?.description"
                :constraint="extraHelp(field)?.constraint"
              />
            </template>
            <UToggleGroup
              v-if="extraEditor(field).kind === 'select' && extraSelectUsesToggleGroup(field)"
              :model-value="serializeChannelFieldValue(field, extraValue(field))"
              attached
              color="neutral"
              variant="outline"
              active-variant="subtle"
              :items="extraSelectItems(field)"
              class="w-full"
              @update:model-value="updateExtraSelect(field, $event)"
            />

            <USelect
              v-else-if="extraEditor(field).kind === 'select'"
              :model-value="serializeChannelFieldValue(field, extraValue(field))"
              :items="extraSelectItems(field)"
              class="w-full"
              @update:model-value="updateExtra(field, String($event))"
            />

            <UInputNumber
              v-else-if="extraEditor(field).kind === 'integer'"
              :model-value="extraIntegerValue(field)"
              :min="extraIntegerMin(field)"
              :max="extraIntegerMax(field)"
              class="w-full"
              @update:model-value="updateExtra(field, $event ?? 0)"
            />

            <USwitch
              v-else-if="extraEditor(field).kind === 'switch'"
              :model-value="Boolean(extraValue(field))"
              @update:model-value="updateExtra(field, Boolean($event))"
            />

            <UInput
              v-else
              :model-value="serializeChannelFieldValue(field, extraValue(field))"
              class="w-full"
              @update:model-value="updateExtra(field, String($event))"
            />
          </UFormField>
        </div>
      </div>
    </template>

    <template #footer="{ close }">
      <div class="flex w-full items-center gap-2" :class="isCreate ? 'justify-end' : 'justify-between'">
        <UButton
          v-if="!isCreate"
          type="button"
          icon="i-lucide-library"
          color="neutral"
          variant="outline"
          label="Replace from library"
          @click="libraryPickerOpen = true"
        />
        <div class="flex items-center gap-2">
          <UButton v-if="isCreate" type="button" color="neutral" variant="outline" label="Cancel" @click="closeEditor(close)" />
          <UButton v-if="isCreate" type="button" color="primary" label="Add channel" :disabled="!canCreate" @click="submitCreate" />
          <UButton v-else type="button" color="neutral" variant="outline" label="Done" @click="closeEditor(close)" />
        </div>
      </div>
    </template>
  </USlideover>
  <ChannelLibraryPicker
    v-if="!isCreate"
    v-model:open="libraryPickerOpen"
    :validation-radio="validationRadio"
    :license="license"
    @select="applyLibraryChannel"
  />
  <ChannelFitDialog
    v-if="!isCreate && validationRadio"
    v-model:open="libraryFitOpen"
    :channels="pendingLibraryReplace ? [pendingLibraryReplace] : []"
    :slot-numbers="channel ? [channel.channelNumber] : []"
    :radio="validationRadio"
    :license="license"
    title="Replace from library"
    clean-label="Replace"
    @confirm="confirmLibraryReplace"
  />
</template>
