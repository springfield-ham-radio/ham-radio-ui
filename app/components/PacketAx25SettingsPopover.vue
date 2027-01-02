<script setup lang="ts">
import type { PacketSettings } from '~/utils/packet-settings';

defineProps<{
  settings: PacketSettings;
  cardId?: string;
}>();

const emit = defineEmits<{
  update: [patch: Partial<PacketSettings>];
}>();

const moduloItems = [
  { label: '8 (AX.25 2.0)', value: 8 },
  { label: '128 (AX.25 2.2)', value: 128 },
];

/** Commit on change (blur/Enter); per-keystroke updates would clamp partial numbers like "2" of "256". */
function onNumber(key: 'paclen' | 'maxframe' | 't1Ms' | 'n2', event: Event): void {
  const input = event.target;

  if (!(input instanceof HTMLInputElement) || input.value.trim() === '') {
    return;
  }

  const value = Number(input.value);

  if (Number.isFinite(value)) {
    emit('update', { [key]: value });
  }
}
</script>

<template>
  <UPopover :content="{ side: 'bottom', align: 'end' }">
    <UButton size="xs" color="neutral" variant="outline" label="⚙ AX.25 Settings" />
    <template #content>
      <div class="v4-radio-popover v4-ax25-settings-popover grid w-80 gap-3 p-3">
        <p class="v4-radio-popover__section-title">Link parameters</p>
        <div class="grid grid-cols-2 gap-2">
          <UFormField label="Modulo" class="col-span-2">
            <USelect
              :model-value="settings.modulo"
              :items="moduloItems"
              value-key="value"
              class="w-full"
              @update:model-value="emit('update', { modulo: Number($event) === 128 ? 128 : 8 })"
            />
          </UFormField>
          <UFormField label="Paclen">
            <UInput :model-value="settings.paclen" type="number" inputmode="numeric" class="w-full tabular-nums" @change="onNumber('paclen', $event)" />
          </UFormField>
          <UFormField label="Maxframe">
            <UInput :model-value="settings.maxframe" type="number" inputmode="numeric" class="w-full tabular-nums" @change="onNumber('maxframe', $event)" />
          </UFormField>
          <UFormField label="T1 ms">
            <UInput :model-value="settings.t1Ms" type="number" inputmode="numeric" class="w-full tabular-nums" @change="onNumber('t1Ms', $event)" />
          </UFormField>
          <UFormField label="N2">
            <UInput :model-value="settings.n2" type="number" inputmode="numeric" class="w-full tabular-nums" @change="onNumber('n2', $event)" />
          </UFormField>
        </div>
        <USwitch
          :model-value="settings.acceptIncoming === true"
          label="Accept incoming connections"
          @update:model-value="emit('update', { acceptIncoming: Boolean($event) })"
        />
        <p class="text-xs text-muted">
          SSID and Accept incoming are saved on this radio. Other settings apply on the next link.
        </p>
      </div>
    </template>
  </UPopover>
</template>
