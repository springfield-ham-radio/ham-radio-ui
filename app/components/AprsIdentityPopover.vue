<script setup lang="ts">
import {
  APRS_BEACON_INTERVAL_DEFAULT,
  clampBeaconIntervalMinutes,
} from '~/utils/aprs-beacon';

const props = defineProps<{
  mine: string;
  mineError?: string;
  ackOptIn: boolean;
  ackDetail?: string;
  beaconIntervalMinutes?: number;
  beaconIntervalArmed?: boolean;
}>();

const emit = defineEmits<{
  'update:mine': [value: string];
  'update:ackOptIn': [value: boolean];
  'update:beaconIntervalMinutes': [value: number];
  openBeaconSettings: [];
}>();

const summary = computed(() => {
  const call = props.mine.trim() || 'N0CALL';
  const ack = props.ackOptIn ? 'Auto-ACK On' : 'Auto-ACK Off';

  return `${call} · ${ack}`;
});

const intervalMinutes = computed({
  get: () => props.beaconIntervalMinutes ?? APRS_BEACON_INTERVAL_DEFAULT,
  set: (value: number) => {
    emit('update:beaconIntervalMinutes', clampBeaconIntervalMinutes(value));
  },
});
</script>

<template>
  <UPopover :content="{ side: 'bottom', align: 'start' }">
    <UButton
      size="xs"
      color="neutral"
      variant="outline"
      :label="`${summary} ▾`"
      class="max-w-[14rem] shrink-0 font-mono tabular-nums"
    />
    <template #content>
      <div class="v4-radio-popover flex w-72 flex-col gap-3 p-3">
        <p class="v4-radio-popover__section-title">My station</p>
        <UFormField label="My callsign" :error="mineError">
          <UInput
            :model-value="mine"
            class="w-full font-mono"
            placeholder="N0CALL"
            autocapitalize="characters"
            @update:model-value="emit('update:mine', String($event))"
          />
        </UFormField>
        <USwitch
          :model-value="ackOptIn"
          label="Automatically acknowledge messages"
          :description="ackDetail"
          @update:model-value="emit('update:ackOptIn', Boolean($event))"
        />
        <UFormField label="Beacon interval (minutes)">
          <UInput
            v-model.number="intervalMinutes"
            type="number"
            class="w-full tabular-nums"
            :min="10"
          />
        </UFormField>
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-settings-2"
          label="Beacon position & symbol…"
          @click="emit('openBeaconSettings')"
        />
      </div>
    </template>
  </UPopover>
</template>