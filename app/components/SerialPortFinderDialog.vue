<script setup lang="ts">
import { listSerialPorts, type SerialPortHardware } from '~/utils/serial-port-info';
import { findSerialPortAlias, serialPortLabel } from '~/utils/serial-port-list';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import {
  canUnhideSerialPort,
  diffSerialPortFinderPorts,
  mergeSerialPortAliasIntoSettings,
  mergeSerialPortFinderPorts,
  SERIAL_PORT_FINDER_POLL_MS,
  SERIAL_PORT_FINDER_SETTLE_MS,
  serialPortFinderBaselineKeys,
  serialPortFinderShouldShowTroubleshootHint,
  serialPortFinderDisplayMeta,
  serialPortHiddenReasons,
  unhideSerialPortInSettings,
  type SerialPortFinderScanOptions,
} from '~/utils/serial-port-finder';
import { readSerialPortSettings, writeSerialPortSettings } from '~/utils/serial-port-settings';
import { useSnifferLocalCaptureState } from '~/utils/sniffer-local-capture';

const props = defineProps<{
  open: boolean;
  mode: 'picker' | 'preferences';
}>();

const emit = defineEmits<{
  'update:open': [open: boolean];
  'port-selected': [path: string];
  'preferences-updated': [];
}>();

const isOpen = computed({
  get: () => props.open,
  set: (value: boolean) => emit('update:open', value),
});

type WizardPhase = 'disconnect' | 'detect' | 'result';

const phase = ref<WizardPhase>('disconnect');
const baselineKeys = shallowRef<Set<string>>(new Set());
const hardwareByPath = shallowRef<Record<string, SerialPortHardware>>({});
const visibleNewPorts = shallowRef<string[]>([]);
const hiddenNewPorts = shallowRef<string[]>([]);
const pendingVisible = shallowRef<string[]>([]);
const pendingHidden = shallowRef<string[]>([]);
const settling = shallowRef(false);
const selectedPath = shallowRef<string | undefined>();
const optionalLabel = shallowRef('');
const initialAlias = shallowRef('');
const detectStartedAt = shallowRef(0);
const showTroubleshootHint = shallowRef(false);
const pollBusy = shallowRef(false);
const pollError = shallowRef<string | undefined>();

const { vendorPort: snifferVendorPort } = useSnifferLocalCaptureState();

let pollTimer: ReturnType<typeof setTimeout> | undefined;
let pollGeneration = 0;
let pollInFlightGeneration: number | undefined;
let pollRerunRequested = false;
let settleStartedAt: number | undefined;

// localStorage is not reactive; refresh explicitly when the wizard resets or shows results.
const serialSettings = shallowRef(readSerialPortSettings());

function scanOptions(): SerialPortFinderScanOptions {
  const settings = readSerialPortSettings();

  return {
    settings,
    hardwareByPath: hardwareByPath.value,
    snifferVirtualPath: snifferVendorPort.value,
  };
}

function clearPollTimer(): void {
  if (pollTimer !== undefined) {
    clearTimeout(pollTimer);
    pollTimer = undefined;
  }
}

function stopPolling(): void {
  pollGeneration += 1;
  clearPollTimer();
  pollInFlightGeneration = undefined;
  pollRerunRequested = false;
  pollBusy.value = false;
  settleStartedAt = undefined;
  settling.value = false;
  pendingVisible.value = [];
  pendingHidden.value = [];
}

function resetWizard(): void {
  stopPolling();
  phase.value = 'disconnect';
  baselineKeys.value = new Set();
  hardwareByPath.value = {};
  visibleNewPorts.value = [];
  hiddenNewPorts.value = [];
  selectedPath.value = undefined;
  optionalLabel.value = '';
  initialAlias.value = '';
  detectStartedAt.value = 0;
  showTroubleshootHint.value = false;
  pollError.value = undefined;
  serialSettings.value = readSerialPortSettings();
}

function schedulePoll(generation: number): void {
  if (generation !== pollGeneration) {
    return;
  }

  clearPollTimer();
  pollTimer = setTimeout(() => {
    void runDetectPoll();
  }, SERIAL_PORT_FINDER_POLL_MS);
}

function finishDetection(): void {
  visibleNewPorts.value = [...pendingVisible.value];
  hiddenNewPorts.value = [...pendingHidden.value];
  const settings = readSerialPortSettings();
  serialSettings.value = settings;
  const firstVisible = visibleNewPorts.value[0];
  const firstUnhideableHidden = hiddenNewPorts.value.find((path) => canUnhideSerialPort(path, settings));

  selectedPath.value = firstVisible ?? firstUnhideableHidden;
  prefillLabelForPath(selectedPath.value);
  stopPolling();
  phase.value = 'result';
}

function prefillLabelForPath(path: string | undefined): void {
  if (!path) {
    optionalLabel.value = '';
    initialAlias.value = '';
    return;
  }

  const alias = findSerialPortAlias(path, readSerialPortSettings().portAliases)?.name?.trim() ?? '';

  optionalLabel.value = alias;
  initialAlias.value = alias;
}

async function captureBaseline(): Promise<void> {
  stopPolling();
  const generation = pollGeneration;
  pollError.value = undefined;

  try {
    const { paths, info } = await listSerialPorts();

    if (generation !== pollGeneration) {
      return;
    }

    hardwareByPath.value = info;
    baselineKeys.value = serialPortFinderBaselineKeys(paths, scanOptions());
    phase.value = 'detect';
    detectStartedAt.value = Date.now();
    showTroubleshootHint.value = false;
    void runDetectPoll();
  } catch (cause) {
    console.error('Failed to snapshot serial ports', cause);

    if (generation === pollGeneration) {
      pollError.value = 'Could not read the serial port list. Try Refresh on the port picker, then run Find port again.';
    }
  }
}

async function runDetectPoll(options?: { rerunIfBusy?: boolean }): Promise<void> {
  if (pollInFlightGeneration === pollGeneration) {
    if (options?.rerunIfBusy) {
      pollRerunRequested = true;
    }

    return;
  }

  clearPollTimer();
  const generation = pollGeneration;
  pollInFlightGeneration = generation;
  pollBusy.value = true;

  try {
    const { paths, info } = await listSerialPorts();

    if (generation !== pollGeneration) {
      return;
    }

    pollError.value = undefined;
    hardwareByPath.value = { ...hardwareByPath.value, ...info };

    const diff = diffSerialPortFinderPorts({
      baselineKeys: baselineKeys.value,
      currentPaths: paths,
      options: scanOptions(),
    });

    baselineKeys.value = diff.baselineKeys;

    if (diff.visibleNewPorts.length > 0 || diff.hiddenNewPorts.length > 0) {
      if (settleStartedAt === undefined) {
        settleStartedAt = Date.now();
        settling.value = true;
        showTroubleshootHint.value = false;
      }

      pendingVisible.value = mergeSerialPortFinderPorts(pendingVisible.value, diff.visibleNewPorts);
      pendingHidden.value = mergeSerialPortFinderPorts(pendingHidden.value, diff.hiddenNewPorts);
    } else if (settleStartedAt === undefined && serialPortFinderShouldShowTroubleshootHint(detectStartedAt.value, Date.now())) {
      showTroubleshootHint.value = true;
    }
  } catch (cause) {
    console.error('Failed to poll serial ports', cause);

    if (generation === pollGeneration) {
      pollError.value = 'Serial port polling failed. Use Check again or Back to retry.';
    }
  } finally {
    if (pollInFlightGeneration === generation) {
      pollInFlightGeneration = undefined;
      pollBusy.value = false;
    }
  }

  if (generation !== pollGeneration) {
    return;
  }

  if (settleStartedAt !== undefined && Date.now() - settleStartedAt >= SERIAL_PORT_FINDER_SETTLE_MS) {
    finishDetection();
    return;
  }

  if (pollRerunRequested) {
    pollRerunRequested = false;
    void runDetectPoll();
    return;
  }

  schedulePoll(generation);
}

function goBackToDisconnect(): void {
  stopPolling();
  phase.value = 'disconnect';
  visibleNewPorts.value = [];
  hiddenNewPorts.value = [];
  selectedPath.value = undefined;
  showTroubleshootHint.value = false;
  pollError.value = undefined;
}

function portRowMeta(path: string) {
  return serialPortFinderDisplayMeta(path, scanOptions());
}

function hiddenPortAlertDescription(path: string): string | undefined {
  const reasons = serialPortHiddenReasons(path, serialSettings.value);

  if (reasons.commonSystem && reasons.excludedNames.length === 0) {
    return 'This is a macOS system port. Turn off Hide common system ports in Preferences → Serial ports to show it.';
  }

  if (reasons.commonSystem) {
    return 'Also hidden by Hide common system ports. Turn that off in Preferences → Serial ports.';
  }

  if (reasons.excludedNames.length > 0) {
    const names = reasons.excludedNames.map((name) => `“${name}”`).join(', ');

    return `Removes ${names} from Hide named ports.`;
  }

  return undefined;
}

const labelChanged = computed(() => optionalLabel.value.trim() !== initialAlias.value.trim());

const canUsePort = computed(() => {
  const path = selectedPath.value?.trim();

  return Boolean(path && visibleNewPorts.value.includes(path));
});

function persistOptionalAlias(path: string): void {
  if (!labelChanged.value) {
    return;
  }

  const current = readSerialPortSettings();
  const next = mergeSerialPortAliasIntoSettings(current, path, optionalLabel.value);

  writeSerialPortSettings(next);
}

function finishPicker(): void {
  const path = selectedPath.value;

  if (!path) {
    return;
  }

  persistOptionalAlias(path);
  emit('port-selected', path);
  isOpen.value = false;
}

function finishPreferences(): void {
  const path = selectedPath.value ?? hiddenNewPorts.value[0];

  if (path && labelChanged.value) {
    persistOptionalAlias(path);
    emit('preferences-updated');
  }

  isOpen.value = false;
}

function unhidePath(path: string): void {
  let next = unhideSerialPortInSettings(readSerialPortSettings(), path);

  if (path === selectedPath.value?.trim() && labelChanged.value) {
    next = mergeSerialPortAliasIntoSettings(next, path, optionalLabel.value);
  }

  writeSerialPortSettings(next);

  if (props.mode === 'picker') {
    emit('port-selected', path);
    isOpen.value = false;
    return;
  }

  emit('preferences-updated');
  isOpen.value = false;
}

watch(selectedPath, (path) => {
  if (phase.value === 'result') {
    prefillLabelForPath(path);
  }
});

watch(
  () => props.open,
  (open) => {
    if (open) {
      resetWizard();
      return;
    }

    resetWizard();
  },
);

onBeforeUnmount(() => {
  stopPolling();
});
</script>

<template>
  <UModal
    v-if="isTauriRuntime()"
    v-model:open="isOpen"
    title="Find serial port"
    description="Unplug and replug the programming cable to identify the correct port."
    class="max-w-lg"
  >
    <template #body>
      <div v-if="phase === 'disconnect'" class="flex flex-col gap-4">
        <p class="text-sm text-muted">
          Disconnect the radio's USB cable from your computer (if it's connected), then click Next.
        </p>
        <UAlert
          v-if="pollError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="pollError"
        />
      </div>

      <div v-else-if="phase === 'detect'" class="flex flex-col gap-4">
        <p v-if="settling" class="text-sm text-muted">
          Port found. Checking for a second port…
        </p>
        <p v-else class="text-sm text-muted">
          Plug the cable into your computer now. Waiting for a new port…
        </p>
        <UAlert
          v-if="pollError"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="pollError"
        />
        <UAlert
          v-if="showTroubleshootHint"
          color="info"
          variant="subtle"
          icon="i-lucide-usb"
          title="Still waiting for a port"
          description="Check the USB-serial driver, try a data-capable cable or another USB port, and on Linux confirm your user is in the dialout group."
        />
        <div class="flex flex-wrap gap-2">
          <UButton
            label="Back"
            color="neutral"
            variant="outline"
            @click="goBackToDisconnect"
          />
          <UButton
            label="Check again"
            color="neutral"
            variant="soft"
            :loading="pollBusy"
            @click="runDetectPoll({ rerunIfBusy: true })"
          />
        </div>
      </div>

      <div v-else class="flex flex-col gap-4">
        <p v-if="visibleNewPorts.length > 0" class="text-sm font-medium text-highlighted">
          {{ visibleNewPorts.length === 1 ? 'Port detected' : 'Multiple ports detected' }}
        </p>

        <UAlert
          v-for="path in hiddenNewPorts"
          :key="`hidden-${path}`"
          color="warning"
          variant="subtle"
          icon="i-lucide-eye-off"
          :title="`Found ${path}, but it is hidden by Preferences → Serial ports`"
          :description="hiddenPortAlertDescription(path)"
        >
          <template v-if="canUnhideSerialPort(path, serialSettings)" #actions>
            <UButton
              :label="mode === 'picker' ? 'Unhide and use' : 'Unhide'"
              color="neutral"
              variant="outline"
              size="sm"
              @click="unhidePath(path)"
            />
          </template>
        </UAlert>

        <div v-if="visibleNewPorts.length > 1" class="flex flex-col gap-2" role="radiogroup" aria-label="Detected ports">
          <button
            v-for="path in visibleNewPorts"
            :key="path"
            type="button"
            class="rounded-lg border border-default px-3 py-2 text-left text-sm transition-colors hover:bg-elevated/80"
            :class="selectedPath === path ? 'ring-2 ring-primary' : ''"
            role="radio"
            :aria-checked="selectedPath === path"
            @click="selectedPath = path"
          >
            <span class="font-medium text-highlighted">{{ serialPortLabel(path, serialSettings.portAliases) }}</span>
            <span class="mt-0.5 block text-xs text-muted">
              {{ path }}
              <template v-if="portRowMeta(path).chipsetLabel"> · {{ portRowMeta(path).chipsetLabel }}</template>
              <template v-if="portRowMeta(path).alias"> · {{ portRowMeta(path).alias }}</template>
            </span>
          </button>
        </div>

        <template v-else-if="visibleNewPorts.length === 1">
          <div
            v-for="path in visibleNewPorts"
            :key="path"
            class="rounded-lg border border-default px-3 py-2 text-sm"
          >
            <p class="font-medium text-highlighted">{{ serialPortLabel(path, serialSettings.portAliases) }}</p>
            <p class="text-xs text-muted">
              {{ path }}
              <template v-if="portRowMeta(path).chipsetLabel"> · {{ portRowMeta(path).chipsetLabel }}</template>
              <template v-if="portRowMeta(path).alias"> · {{ portRowMeta(path).alias }}</template>
            </p>
          </div>
        </template>

        <UFormField
          v-if="selectedPath"
          label="Label this port (optional)"
          class="w-full"
        >
          <UInput v-model="optionalLabel" placeholder="Kenwood cable" class="w-full" />
        </UFormField>
      </div>
    </template>

    <template #footer="{ close }">
      <div class="flex w-full flex-wrap justify-end gap-2">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />

        <UButton
          v-if="phase === 'disconnect'"
          label="Next"
          color="primary"
          @click="captureBaseline()"
        />

        <template v-else>
          <UButton
            v-if="mode === 'picker' && canUsePort"
            label="Use this port"
            color="primary"
            @click="finishPicker()"
          />
          <UButton
            v-else-if="mode === 'preferences'"
            :label="labelChanged ? 'Save label' : 'Done'"
            color="primary"
            @click="finishPreferences()"
          />
          <UButton
            v-else
            label="Done"
            color="primary"
            @click="isOpen = false"
          />
        </template>
      </div>
    </template>
  </UModal>
</template>