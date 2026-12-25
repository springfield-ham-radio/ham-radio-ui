<script setup lang="ts">
import { computed, ref } from 'vue';
import type { DropdownMenuItem } from '@nuxt/ui';
import {
  APRS_LAST_HEARD_DEFAULT_MS,
  type AprsLastHeardMs,
} from '~/utils/aprs-type-filter';
import {
  APRS_LAST_HEARD_PRESET_MS,
  aprsLastHeardMatchesPreset,
  aprsLastHeardMenuButtonLabel,
  aprsLastHeardPresetFadeNote,
  parseAprsLastHeardCustomValue,
  type AprsLastHeardCustomUnit,
} from '~/utils/aprs-last-heard';

const props = defineProps<{
  modelValue: AprsLastHeardMs;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: AprsLastHeardMs];
}>();

const customOpen = ref(false);
const customAmount = ref('24');
const customUnit = ref<AprsLastHeardCustomUnit>('h');
const customError = ref<string | undefined>();

const buttonLabel = computed(() => aprsLastHeardMenuButtonLabel(props.modelValue));

function selectPreset(ms: AprsLastHeardMs): void {
  customOpen.value = false;
  customError.value = undefined;
  emit('update:modelValue', ms);
}

function openCustom(): void {
  customOpen.value = true;
  customError.value = undefined;

  if (props.modelValue !== null && !aprsLastHeardMatchesPreset(props.modelValue, APRS_LAST_HEARD_PRESET_MS.hour)
    && !aprsLastHeardMatchesPreset(props.modelValue, APRS_LAST_HEARD_PRESET_MS.sixHours)
    && !aprsLastHeardMatchesPreset(props.modelValue, APRS_LAST_HEARD_PRESET_MS.day)) {
    if (props.modelValue % (24 * 3_600_000) === 0) {
      customAmount.value = String(props.modelValue / (24 * 3_600_000));
      customUnit.value = 'd';
    } else if (props.modelValue % 3_600_000 === 0) {
      customAmount.value = String(props.modelValue / 3_600_000);
      customUnit.value = 'h';
    } else {
      customAmount.value = String(Math.round(props.modelValue / 60_000));
      customUnit.value = 'min';
    }
  }
}

function applyCustom(): void {
  const parsed = parseAprsLastHeardCustomValue(customAmount.value, customUnit.value);

  if (!parsed.ok) {
    customError.value = parsed.message;
    return;
  }

  customError.value = undefined;
  customOpen.value = false;
  emit('update:modelValue', parsed.ms);
}

const menuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Any time',
      type: 'radio' as const,
      checked: props.modelValue === null,
      onSelect: () => selectPreset(null),
    },
    {
      label: 'Last 1 hour',
      type: 'radio' as const,
      checked: aprsLastHeardMatchesPreset(props.modelValue, APRS_LAST_HEARD_PRESET_MS.hour),
      onSelect: () => selectPreset(APRS_LAST_HEARD_PRESET_MS.hour),
    },
    {
      label: 'Last 6 hours',
      type: 'radio' as const,
      checked: aprsLastHeardMatchesPreset(props.modelValue, APRS_LAST_HEARD_PRESET_MS.sixHours),
      onSelect: () => selectPreset(APRS_LAST_HEARD_PRESET_MS.sixHours),
    },
    {
      label: `Last 24 hours${aprsLastHeardPresetFadeNote(APRS_LAST_HEARD_DEFAULT_MS)}`,
      type: 'radio' as const,
      checked: aprsLastHeardMatchesPreset(props.modelValue, APRS_LAST_HEARD_PRESET_MS.day),
      onSelect: () => selectPreset(APRS_LAST_HEARD_PRESET_MS.day),
    },
    {
      label: 'Custom…',
      onSelect: () => openCustom(),
    },
  ],
]);
</script>

<template>
  <UDropdownMenu :items="menuItems" :content="{ align: 'start' }">
    <UButton
      color="neutral"
      variant="outline"
      size="sm"
      :label="buttonLabel"
      trailing-icon="i-lucide-chevron-down"
    />
  </UDropdownMenu>

  <UModal v-model:open="customOpen" title="Custom last heard" :ui="{ content: 'sm:max-w-xs' }">
    <template #body>
      <div class="flex flex-col gap-2">
        <div class="flex items-start gap-2">
          <UInput v-model="customAmount" inputmode="numeric" size="sm" class="min-w-0 flex-1" @keydown.enter.prevent="applyCustom" />
          <USelectMenu v-model="customUnit" :items="['min', 'h', 'd']" size="sm" class="w-16" />
        </div>
        <p v-if="customError" class="text-xs text-error">{{ customError }}</p>
      </div>
    </template>
    <template #footer>
      <UButton size="sm" color="neutral" variant="ghost" label="Cancel" @click="customOpen = false" />
      <UButton size="sm" color="primary" label="Apply" @click="applyCustom" />
    </template>
  </UModal>
</template>