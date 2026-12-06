<script setup lang="ts">
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { snifferPacketsFromSerialLog } from '~/utils/sniffer-capture';
import { serialLogEntryCount } from '~/utils/serial-log-file';
import { serialPortLabel } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';

const props = defineProps<{
  savedRadioId?: string;
}>();

const { configurations } = useRadio();
const { radioById } = useSavedRadios();
const { cardById } = useRadioBoard();
const {
  liveRadios,
  connected,
  failedConnectLog,
  debugLogging,
  setDebugLogging,
  clearSerialLog,
  saveSerialLog,
} = useCat();

const debugPort = ref<string | undefined>();
const savingSerialLog = ref(false);

const savedRadio = computed(() => {
  const saved = radioById(props.savedRadioId);

  if (saved) {
    return saved;
  }

  const guest = cardById(props.savedRadioId)?.guest;

  if (!guest || !props.savedRadioId) {
    return undefined;
  }

  return { id: props.savedRadioId, ...guest };
});
const boundConfig = computed(() => {
  if (!savedRadio.value) {
    return undefined;
  }

  return configurations.value.find((config) => String(config.id.model) === savedRadio.value?.model);
});
const boundSupportsCat = computed(() => (boundConfig.value ? radioSupportsLiveCat(boundConfig.value) : false));
const boundPort = computed(() => cardById(props.savedRadioId)?.catPort);
const visibleLiveRadios = computed(() => {
  if (!props.savedRadioId) {
    return liveRadios.value;
  }

  const port = boundPort.value;

  if (!port) {
    return [];
  }

  return liveRadios.value.filter((radio) => radio.port === port);
});

const debugPortItems = computed(() => {
  const liveItems = visibleLiveRadios.value.map((radio) => ({
    label: `${radio.radio.name} · ${serialPortLabel(radio.port, readSerialPortSettings().portAliases)}`,
    value: radio.port,
  }));

  if (failedConnectLog.value && liveItems.every((item) => item.value !== 'failed')) {
    liveItems.push({ label: 'Last failed connect', value: 'failed' });
  }

  return liveItems;
});

const activeDebugRadio = computed(() => {
  if (debugPort.value === 'failed') {
    return undefined;
  }

  return visibleLiveRadios.value.find((radio) => radio.port === debugPort.value) ?? visibleLiveRadios.value[0];
});

const debugLog = computed(() => {
  if (debugPort.value === 'failed') {
    return failedConnectLog.value;
  }

  return activeDebugRadio.value?.serialLog ?? failedConnectLog.value;
});

const debugPackets = computed(() => snifferPacketsFromSerialLog(debugLog.value));

const debugSummary = computed(() => {
  const frames = serialLogEntryCount(debugLog.value);
  const frameLabel = `${frames} frame${frames === 1 ? '' : 's'}`;

  if (frames === 0) {
    return debugLogging.value
      ? 'Capturing serial traffic from CAT sessions.'
      : 'Capture is off. Connect still logs the handshake; turn Capture on for live traffic.';
  }

  if (debugPort.value === 'failed' || (!activeDebugRadio.value && failedConnectLog.value)) {
    return `Last failed connect · ${frameLabel}`;
  }

  const name = activeDebugRadio.value?.radio.name ?? 'CAT';

  if (!connected.value) {
    return `Last session · ${name} · ${frameLabel}`;
  }

  return `${debugLogging.value ? 'Capturing' : 'Paused'} · ${name} · ${frameLabel}`;
});

watch(
  () => visibleLiveRadios.value.map((radio) => radio.port).join('\0'),
  () => {
    if (debugPort.value && visibleLiveRadios.value.some((radio) => radio.port === debugPort.value)) {
      return;
    }

    if (debugPort.value === 'failed' && failedConnectLog.value) {
      return;
    }

    debugPort.value = visibleLiveRadios.value[0]?.port ?? (failedConnectLog.value ? 'failed' : undefined);
  },
  { immediate: true },
);

watch(failedConnectLog, (log) => {
  if (log && visibleLiveRadios.value.length === 0) {
    debugPort.value = 'failed';
  }
});

async function onSaveSerialLog(): Promise<void> {
  savingSerialLog.value = true;

  try {
    await saveSerialLog(debugPort.value);
  } finally {
    savingSerialLog.value = false;
  }
}

function onClearSerialLog(): void {
  clearSerialLog(debugPort.value);
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pt-3">
    <div
      v-if="savedRadioId && !boundSupportsCat"
      class="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center"
    >
      <p class="text-sm text-muted">
        {{ savedRadio?.name ?? 'This radio' }} does not support live CAT.
      </p>
    </div>

    <template v-else>
      <div class="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <p class="min-w-0 text-xs text-muted">{{ debugSummary }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <USelectMenu
            v-if="debugPortItems.length > 1"
            v-model="debugPort"
            :items="debugPortItems"
            value-key="value"
            class="w-56"
          />
          <USwitch
            :model-value="debugLogging"
            size="sm"
            label="Capture"
            @update:model-value="setDebugLogging"
          />
          <UButton
            icon="i-lucide-eraser"
            color="neutral"
            variant="outline"
            size="sm"
            label="Clear"
            :disabled="debugPackets.length === 0"
            @click="onClearSerialLog"
          />
          <UButton
            icon="i-lucide-file-text"
            color="neutral"
            variant="outline"
            size="sm"
            label="Save serial log"
            :disabled="debugPackets.length === 0 || savingSerialLog"
            :loading="savingSerialLog"
            @click="onSaveSerialLog"
          />
        </div>
      </div>
      <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
        <SerialTrafficList
          :packets="debugPackets"
          :empty="
            debugLogging
              ? 'Connect CAT to capture serial traffic. Failed connects stay here so you can see the wake CR and ID exchange.'
              : 'Capture is off, so live CAT traffic is not recorded. Connect still logs the handshake, including failed connects.'
          "
        />
      </div>
    </template>
  </div>
</template>
