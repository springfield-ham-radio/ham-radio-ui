<script setup lang="ts">
import type { PacketSettings } from '~/utils/packet-settings';

const props = defineProps<{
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

function onNumber(key: 'paclen' | 'maxframe' | 't1Ms' | 'n2', value: string | number): void {
  emit('update', { [key]: Number(value) });
}
</script>

<template>
  <UPopover :content="{ side: 'bottom', align: 'end' }">
    <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-settings" label="⚙ AX.25 Settings" />
    <template #content>
      <div class="v4-radio-popover v4-ax25-settings-popover grid gap-3 p-3">
        <p class="v4-radio-popover__section-title">Link parameters</p>
        <div class="grid gap-2 @min-[20rem]:grid-cols-2">
          <UFormField label="Modulo">
            <USelect
              :model-value="settings.modulo"
              :items="moduloItems"
              value-key="value"
              class="w-full"
              @update:model-value="emit('update', { modulo: Number($event) === 128 ? 128 : 8 })"
            />
          </UFormField>
          <UFormField label="Paclen">
            <UInput :model-value="settings.paclen" type="number" class="tabular-nums" @update:model-value="onNumber('paclen', $event)" />
          </UFormField>
          <UFormField label="Maxframe">
            <UInput :model-value="settings.maxframe" type="number" class="tabular-nums" @update:model-value="onNumber('maxframe', $event)" />
          </UFormField>
          <UFormField label="T1 ms">
            <UInput :model-value="settings.t1Ms" type="number" class="tabular-nums" @update:model-value="onNumber('t1Ms', $event)" />
          </UFormField>
          <UFormField label="N2">
            <UInput :model-value="settings.n2" type="number" class="tabular-nums" @update:model-value="onNumber('n2', $event)" />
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