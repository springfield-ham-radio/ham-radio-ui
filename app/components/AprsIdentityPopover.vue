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
  /** Interval edits are saved into the beacon settings, so they need a configured beacon. */
  beaconConfigured?: boolean;
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  'update:mine': [value: string];
  'update:ackOptIn': [value: boolean];
  'update:beaconIntervalMinutes': [value: number];
  openBeaconSettings: [];
}>();

const mineInput = useTemplateRef<{ inputRef?: HTMLInputElement }>('mineInput');

const summary = computed(() => {
  const call = props.mine.trim() || 'N0CALL';
  const ack = props.ackOptIn ? 'Auto-ACK On' : 'Auto-ACK Off';

  return `${call} · ${ack}`;
});

const intervalDraft = ref(String(props.beaconIntervalMinutes ?? APRS_BEACON_INTERVAL_DEFAULT));

watch(
  () => props.beaconIntervalMinutes,
  (minutes) => {
    intervalDraft.value = String(minutes ?? APRS_BEACON_INTERVAL_DEFAULT);
  },
);

watch(open, (isOpen) => {
  if (isOpen) {
    void nextTick(() => mineInput.value?.inputRef?.focus());
  }
});

function commitInterval(): void {
  const parsed = Number(intervalDraft.value);

  if (!Number.isFinite(parsed) || intervalDraft.value.trim() === '') {
    intervalDraft.value = String(props.beaconIntervalMinutes ?? APRS_BEACON_INTERVAL_DEFAULT);
    return;
  }

  const minutes = clampBeaconIntervalMinutes(parsed);
  intervalDraft.value = String(minutes);

  if (minutes !== props.beaconIntervalMinutes) {
    emit('update:beaconIntervalMinutes', minutes);
  }
}

function openBeaconSettings(): void {
  open.value = false;
  emit('openBeaconSettings');
}
</script>

<template>
  <UPopover v-model:open="open" :content="{ side: 'bottom', align: 'start' }">
    <UButton
      size="xs"
      color="neutral"
      variant="outline"
      :label="`${summary} ▾`"
      :aria-label="`APRS identity: ${summary}`"
      class="max-w-[14rem] shrink-0 font-mono tabular-nums"
    />
    <template #content>
      <div class="v4-radio-popover flex w-72 flex-col gap-3 p-3">
        <p class="v4-radio-popover__section-title">My station</p>
        <UFormField label="My callsign" :error="mineError">
          <UInput
            ref="mineInput"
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
        <UFormField
          label="Beacon interval (minutes)"
          :hint="beaconConfigured ? undefined : 'Set position first'"
        >
          <UInput
            v-model="intervalDraft"
            type="number"
            inputmode="numeric"
            class="w-full tabular-nums"
            :min="10"
            :disabled="!beaconConfigured"
            @blur="commitInterval"
            @keydown.enter.prevent="commitInterval"
          />
        </UFormField>
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-settings-2"
          label="Beacon position & symbol…"
          @click="openBeaconSettings"
        />
      </div>
    </template>
  </UPopover>
</template>
