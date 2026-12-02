<script setup lang="ts">
import { SerialPort } from 'tauri-plugin-serialplugin-api';
import { serialPortLabel, serialPortSelectItems, type SerialPortOption } from '~/utils/serial-port-list';
import {
  readSnifferSettings,
  snifferHttpUrl,
  snifferLocalHttpUrl,
  type SnifferCaptureMode,
  writeSnifferSettings,
} from '~/utils/sniffer-settings';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { openExternalPath } from '~/utils/open-local-path';
import {
  buildSnifferBridgeStartBody,
  createLocalSnifferPair,
  destroyLocalSnifferPair,
  ensureLocalSnifferProcess,
  isCapturingBridge,
  localSnifferPairStatus,
  resolveLocalCaptureLogFile,
} from '~/utils/sniffer-local';
import { canStartLocalCapture, useSnifferLocalCaptureState } from '~/utils/sniffer-local-capture';
import {
  SNIFFER_MIN_CAPTURE_VERSION,
  snifferVersionTooOldForLocalCapture,
} from '~/utils/sniffer-version';
import { readSerialPortSettings } from '~/utils/serial-port-settings';

const baudRateItems = [
  { label: '9600', value: 9600 },
  { label: '19200', value: 19200 },
  { label: '38400', value: 38400 },
  { label: '57600', value: 57600 },
  { label: '115200', value: 115200 },
];

const captureMode = ref<SnifferCaptureMode>(readSnifferSettings().captureMode);
const snifferSettings = ref(readSnifferSettings());
const { vendorPort, capturing: localCapturing } = useSnifferLocalCaptureState();

const computerPort = ref<string>();
const radioPort = ref<string>();
const manualComputerPort = ref('');
const baudRate = ref(9600);
const comAppPort = ref(snifferSettings.value.comAppPort ?? '');
const comSnifferPort = ref(snifferSettings.value.comSnifferPort ?? '');
const appPortPath = ref('');
const snifferComputerPath = ref('');
const lastCaptureLogFile = ref<string | undefined>();
const lastSnifferProcessLog = ref<string | undefined>();

const { activeRadioId, getConfiguration } = useRadio();
const radioConfig = computed(() => (activeRadioId.value ? getConfiguration(activeRadioId.value) : undefined));

const defaultModem = computed(() => ({
  rts: radioConfig.value?.serialConfig.rts ?? true,
  dtr: radioConfig.value?.serialConfig.dtr ?? true,
  baudRate: radioConfig.value?.serialConfig.baudRate ?? 9600,
}));

const {
  reachable,
  snifferVersion,
  status,
  ports,
  portsPending,
  packets,
  errorMessage,
  starting,
  stopping,
  saving,
  refreshPorts,
  start,
  stop,
  clearPackets,
  saveCapture,
  startWatching,
  stopWatching,
  connect,
} = useSniffer({
  captureMode: () => captureMode.value,
  localPort: () => snifferSettings.value.port,
});

const isLocalCapture = computed(() => captureMode.value === 'local');
const isDesktop = computed(() => isTauriRuntime());
const isWindows = ref(false);

const connectionLabel = computed(() => {
  return reachable.value ? 'Connected' : 'Disconnected';
});

const connectionBadgeColor = computed(() => {
  return reachable.value ? 'success' : 'warning';
});

const bridgeLabel = computed(() => {
  return status.value.running ? 'Running' : 'Stopped';
});

const bridgeBadgeColor = computed(() => {
  return status.value.running ? 'success' : 'neutral';
});

const capturing = computed(() => isCapturingBridge(status.value));

const showBridgeBadge = computed(() => reachable.value);

const bridgeDiagnostics = computed(() => {
  const computer = status.value.computerPortOpen ? 'Computer open' : 'Computer closed';
  const radio = status.value.radioPortOpen ? 'Radio open' : 'Radio closed';
  const computerBytes = status.value.bytesComputerToRadio ?? 0;
  const radioBytes = status.value.bytesRadioToComputer ?? 0;
  const writeErrors = status.value.writeErrors ?? 0;
  const parts = [`${computer}`, `${radio}`, `C→R ${computerBytes} B`, `R→C ${radioBytes} B`];

  if (writeErrors > 0) {
    parts.push(`${writeErrors} write errors`);
  }

  if (status.value.warnings && status.value.warnings.length > 0) {
    parts.push(`${status.value.warnings.length} modem warnings`);
  }

  return parts.join(' · ');
});

const radioPortItems = computed((): SerialPortOption[] => {
  const items = [...ports.value];

  for (const path of [status.value.computerPort, status.value.radioPort]) {
    if (path && !items.some((item) => item.value === path)) {
      items.push({ label: serialPortLabel(path), value: path });
    }
  }

  return items;
});

const localRadioPortItems = ref<SerialPortOption[]>([]);
const localRadioPortsPending = ref(false);

const portItems = computed(() => (isLocalCapture.value ? localRadioPortItems.value : radioPortItems.value));
const portsLoading = computed(() => (isLocalCapture.value ? localRadioPortsPending.value : portsPending.value));

const effectiveComputerPort = computed(() => {
  if (isLocalCapture.value) {
    return snifferComputerPath.value;
  }

  return (computerPort.value ?? manualComputerPort.value.trim()) || undefined;
});

const canToggleBridge = computed(() => {
  if (starting.value || stopping.value || localCaptureBusy.value) {
    return false;
  }

  if (isLocalCapture.value) {
    return canStartLocalCapture({
      bridgeRunning: status.value.running,
      radioPort: radioPort.value,
      comAppPort: comAppPort.value,
      comSnifferPort: comSnifferPort.value,
      isWindows: isWindows.value,
    });
  }

  if (!reachable.value) {
    return false;
  }

  if (status.value.running) {
    return true;
  }

  return Boolean(effectiveComputerPort.value && radioPort.value);
});

const localCaptureBusy = ref(false);

const versionTooOldForLocal = computed(() => {
  if (!isLocalCapture.value) {
    return false;
  }

  return snifferVersionTooOldForLocalCapture(snifferVersion.value, SNIFFER_MIN_CAPTURE_VERSION);
});

const emptyTrafficHint = computed(() => {
  if (!status.value.running) {
    return isLocalCapture.value
      ? 'Start capture to bridge the virtual app port and the programming cable.'
      : 'Turn on Bridge ports to capture serial traffic.';
  }

  const received = (status.value.bytesComputerToRadio ?? 0) + (status.value.bytesRadioToComputer ?? 0);

  if (received === 0) {
    return 'Bridge is up but the UART has delivered 0 bytes. The selected port is not receiving, even if a scope sees TX.';
  }

  if (status.value.packetCount > 0) {
    return 'Loading captured frames.';
  }

  return 'Bytes arrived; waiting for a coalesced traffic frame.';
});

watch(
  () => [status.value.running, status.value.computerPort, status.value.radioPort, status.value.baudRate] as const,
  () => {
    if (!status.value.running) {
      return;
    }

    if (!computerPort.value && status.value.computerPort) {
      computerPort.value = status.value.computerPort;
    }

    if (!radioPort.value && status.value.radioPort) {
      radioPort.value = status.value.radioPort;
    }

    if (status.value.baudRate) {
      baudRate.value = status.value.baudRate;
    }
  },
  { immediate: true },
);

watch(capturing, (active) => {
  localCapturing.value = active;
});

watch(
  defaultModem,
  (modem) => {
    if (!status.value.running) {
      baudRate.value = modem.baudRate;
    }
  },
  { immediate: true },
);

const offlineDescription = computed(() => {
  if (isLocalCapture.value) {
    return `Start the local sniffer on ${snifferLocalHttpUrl(snifferSettings.value.port)} from this tab, or turn on Running under Preferences → Sniffer.`;
  }

  return `Start the sniffer under Preferences → Sniffer (${snifferHttpUrl(snifferSettings.value)}).`;
});

async function refreshLocalRadioPorts(): Promise<void> {
  localRadioPortsPending.value = true;

  try {
    const available = await SerialPort.available_ports();
    localRadioPortItems.value = serialPortSelectItems(Object.keys(available), readSerialPortSettings());
  } catch {
    localRadioPortItems.value = [];
  } finally {
    localRadioPortsPending.value = false;
  }
}

async function refreshPortLists(): Promise<void> {
  if (isLocalCapture.value) {
    await refreshLocalRadioPorts();
    return;
  }

  await refreshPorts();
}

function persistCaptureMode(mode: SnifferCaptureMode): void {
  captureMode.value = mode;
  const next = { ...readSnifferSettings(), captureMode: mode };
  writeSnifferSettings(next);
  snifferSettings.value = next;
}

function persistComPorts(): void {
  const next = {
    ...readSnifferSettings(),
    comAppPort: comAppPort.value.trim(),
    comSnifferPort: comSnifferPort.value.trim(),
  };
  writeSnifferSettings(next);
  snifferSettings.value = next;
}

async function prepareLocalPaths(): Promise<void> {
  if (!isDesktop.value) {
    throw new Error('Local capture requires the desktop app.');
  }

  const platform = await import('@tauri-apps/plugin-os').then((module) => module.platform());

  if (platform === 'windows') {
    persistComPorts();
    if (!comAppPort.value.trim() || !comSnifferPort.value.trim()) {
      throw new Error('Choose both COM ports for the com0com pair.');
    }

    appPortPath.value = comAppPort.value.trim();
    snifferComputerPath.value = comSnifferPort.value.trim();
    vendorPort.value = appPortPath.value;
    return;
  }

  const pair = await createLocalSnifferPair(snifferSettings.value.installDirectory);
  appPortPath.value = pair.vendorPath;
  snifferComputerPath.value = pair.snifferPath;
  vendorPort.value = pair.vendorPath;
}

async function onStartCapture(): Promise<void> {
  if (isLocalCapture.value) {
    localCaptureBusy.value = true;
    errorMessage.value = '';

    try {
      await ensureLocalSnifferProcess({ ...snifferSettings.value, host: '127.0.0.1', sshEnabled: false });
      await connect();

      if (snifferVersionTooOldForLocalCapture(snifferVersion.value, SNIFFER_MIN_CAPTURE_VERSION)) {
        throw new Error(
          `Sniffer ${snifferVersion.value ?? 'unknown'} is older than ${SNIFFER_MIN_CAPTURE_VERSION}. Run Install under Preferences → Sniffer.`,
        );
      }

      await prepareLocalPaths();
      const logFile = await resolveLocalCaptureLogFile(snifferSettings.value.installDirectory);

      const body = buildSnifferBridgeStartBody({
        computerPort: snifferComputerPath.value,
        radioPort: radioPort.value!,
        baudRate: baudRate.value,
        logFile,
        rts: defaultModem.value.rts,
        dtr: defaultModem.value.dtr,
      });

      try {
        await start(body.computerPort, body.radioPort, body.baudRate, {
          logFile: body.logFile,
          rts: body.rts,
          dtr: body.dtr,
        });
      } catch (startError) {
        await destroyLocalSnifferPair().catch(() => undefined);
        throw startError;
      }

      lastCaptureLogFile.value = logFile;
      const { invoke } = await import('@tauri-apps/api/core');
      const installDir = await invoke<string>('expand_user_path', { path: snifferSettings.value.installDirectory });
      lastSnifferProcessLog.value = `${installDir}/sniffer.log`;
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : String(error);
      vendorPort.value = undefined;
      await destroyLocalSnifferPair().catch(() => undefined);
    } finally {
      localCaptureBusy.value = false;
    }

    return;
  }

  const computer = (computerPort.value ?? manualComputerPort.value.trim()) || undefined;
  try {
    await start(computer, radioPort.value, baudRate.value);
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error);
  }
}

async function onStopCapture(): Promise<void> {
  if (isLocalCapture.value) {
    lastCaptureLogFile.value = status.value.logFile ?? lastCaptureLogFile.value;
  }

  await stop();

  if (isLocalCapture.value) {
    vendorPort.value = undefined;
    await destroyLocalSnifferPair().catch(() => undefined);
  }
}

async function onToggleBridge(next: boolean): Promise<void> {
  if (next) {
    await onStartCapture();
    return;
  }

  await onStopCapture();
}

async function openCaptureFile(): Promise<void> {
  const path = lastCaptureLogFile.value ?? status.value.logFile;
  if (!path) {
    return;
  }

  await openExternalPath(path);
}

async function openProcessLog(): Promise<void> {
  const path = lastSnifferProcessLog.value;
  if (!path) {
    return;
  }

  await openExternalPath(path);
}

onMounted(async () => {
  if (isDesktop.value) {
    const { platform } = await import('@tauri-apps/plugin-os');
    isWindows.value = platform() === 'windows';
  }

  snifferSettings.value = readSnifferSettings();
  captureMode.value = snifferSettings.value.captureMode;
  comAppPort.value = snifferSettings.value.comAppPort ?? '';
  comSnifferPort.value = snifferSettings.value.comSnifferPort ?? '';
  startWatching();
  await refreshPortLists();

  if (isDesktop.value) {
    const pairStatus = await localSnifferPairStatus().catch(() => undefined);
    if (pairStatus?.active && pairStatus.vendorPath) {
      vendorPort.value = pairStatus.vendorPath;
      appPortPath.value = pairStatus.vendorPath;
      snifferComputerPath.value = pairStatus.snifferPath ?? '';
    }
  }
});

onBeforeUnmount(() => {
  stopWatching();
  if (localCapturing.value) {
    void onStopCapture();
  }
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-3 pt-2">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <p class="text-sm font-medium text-highlighted">Sniffer</p>
          <UBadge :color="connectionBadgeColor" variant="subtle" size="md">
            {{ connectionLabel }}
          </UBadge>
          <UBadge v-if="reachable && snifferVersion" color="neutral" variant="subtle" size="sm">
            v{{ snifferVersion }}
          </UBadge>
          <UBadge v-if="capturing" color="error" variant="subtle" size="sm">Capturing</UBadge>
          <span v-if="reachable && status.running" class="text-xs text-muted">{{ status.packetCount }} packets</span>
        </div>
        <p class="mt-0.5 text-xs text-muted">
          {{
            isLocalCapture
              ? 'Local capture runs the sniffer on this computer and bridges a virtual app port to the programming cable.'
              : 'Bridges the computer and radio serial ports so you can watch clone-protocol traffic from a 3rd party application.'
          }}
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-1.5">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-file-down"
          label="Save capture"
          :loading="saving"
          :disabled="!reachable || (packets.length === 0 && status.packetCount === 0)"
          @click="saveCapture"
        />
      </div>
    </div>

    <UAlert
      v-if="!reachable"
      color="warning"
      variant="subtle"
      icon="i-lucide-unplug"
      title="Sniffer is not reachable"
      :description="offlineDescription"
    />

    <UAlert
      v-if="isLocalCapture && reachable && versionTooOldForLocal"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="Sniffer update required"
      :description="`Local capture needs sniffer ${SNIFFER_MIN_CAPTURE_VERSION} or newer (installed: ${snifferVersion ?? 'unknown'}). Run Install under Preferences → Sniffer.`"
    />

    <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[minmax(22rem,28rem)_minmax(0,1fr)]">
      <div class="flex h-fit flex-col gap-3 rounded-xl bg-default p-4 shadow-sm ring-1 ring-default">
        <UFormField label="Mode" class="w-full">
          <USelect
            :model-value="captureMode"
            :items="[
              { label: 'Remote HTTP bridge', value: 'remote' },
              { label: 'Local capture', value: 'local' },
            ]"
            value-key="value"
            class="w-full"
            @update:model-value="(value) => persistCaptureMode(value as SnifferCaptureMode)"
          />
        </UFormField>

        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2">
            <p class="text-sm font-medium text-highlighted">{{ isLocalCapture ? 'Capture' : 'Bridge' }}</p>
            <UBadge v-if="showBridgeBadge" :color="bridgeBadgeColor" variant="subtle" size="sm">
              {{ bridgeLabel }}
            </UBadge>
          </div>
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            icon="i-lucide-refresh-cw"
            label="Refresh ports"
            :loading="portsLoading"
            :disabled="!reachable && !isLocalCapture"
            @click="refreshPortLists"
          />
        </div>

        <template v-if="isLocalCapture">
          <UAlert color="neutral" variant="subtle" icon="i-lucide-info" title="Safety">
            <template #description>
              <ul class="list-disc space-y-1 pl-4 text-xs">
                <li>The sniffer holds the real programming cable. Use the app port for HamBench Read/Write while capture runs.</li>
                <li>Only one program should open the app port. Virtual links do not carry baud, RTS, or DTR.</li>
                <li>Stopping capture or quitting HamBench ends the bridge and writes the capture log file.</li>
              </ul>
            </template>
          </UAlert>

          <UFormField
            v-if="isDesktop"
            label="Radio port"
            description="USB programming cable connected to the radio"
            required
            class="w-full"
          >
            <USelect
              v-model="radioPort"
              :items="portItems"
              value-key="value"
              placeholder="Select port"
              class="w-full"
              :disabled="status.running || localCaptureBusy"
            />
          </UFormField>

          <div v-if="appPortPath" class="rounded-lg bg-muted px-3 py-2 text-xs text-muted">
            <p class="font-medium text-highlighted">App port (for Read/Write)</p>
            <p class="mt-1 break-all font-mono">{{ appPortPath }}</p>
          </div>

          <p v-if="isDesktop" class="text-xs text-muted">
            On Windows, install a com0com pair and enter the two COM ports below. On macOS and Linux, HamBench creates a PTY pair under the install directory when capture starts.
          </p>

          <div v-if="isDesktop && isWindows" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="App port (Windows COM)" class="w-full">
              <UInput v-model="comAppPort" placeholder="COM20" :disabled="status.running" @blur="persistComPorts" />
            </UFormField>
            <UFormField label="Sniffer port (Windows COM)" class="w-full">
              <UInput v-model="comSnifferPort" placeholder="COM21" :disabled="status.running" @blur="persistComPorts" />
            </UFormField>
          </div>
        </template>

        <template v-else>
          <UFormField
            label="Computer port"
            description="Debug cable between the computer and the sniffer"
            required
            class="w-full"
          >
            <USelect
              v-model="computerPort"
              :items="portItems"
              value-key="value"
              placeholder="Select port"
              class="w-full"
              :disabled="!reachable || status.running"
            />
          </UFormField>

          <UFormField
            label="Manual computer path"
            description="Optional PTY or COM path when the list omits it"
            class="w-full"
          >
            <UInput v-model="manualComputerPort" placeholder="/tmp/sniffer-computer" :disabled="!reachable || status.running" />
          </UFormField>

          <UFormField
            label="Radio port"
            description="Programming cable between the sniffer and the radio"
            required
            class="w-full"
          >
            <USelect
              v-model="radioPort"
              :items="portItems"
              value-key="value"
              placeholder="Select port"
              class="w-full"
              :disabled="!reachable || status.running"
            />
          </UFormField>
        </template>

        <UFormField label="Baud rate" class="w-full">
          <USelect
            v-model="baudRate"
            :items="baudRateItems"
            value-key="value"
            class="w-full"
            :disabled="(!reachable && !isLocalCapture) || status.running"
          />
        </UFormField>

        <p v-if="status.warnings?.length" class="text-xs text-warning">
          {{ status.warnings.join(' · ') }}
        </p>
        <p v-if="errorMessage" class="text-sm text-error">{{ errorMessage }}</p>

        <div class="flex flex-wrap gap-2">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            label="Open capture file"
            icon="i-lucide-file-text"
            :disabled="!lastCaptureLogFile && !status.logFile"
            @click="openCaptureFile"
          />
          <UButton
            v-if="isLocalCapture"
            color="neutral"
            variant="outline"
            size="sm"
            label="Open process log"
            icon="i-lucide-scroll-text"
            :disabled="!lastSnifferProcessLog"
            @click="openProcessLog"
          />
        </div>

        <div class="flex items-center justify-between gap-3">
          <span class="text-sm font-medium text-highlighted">{{ isLocalCapture ? 'Capture' : 'Bridge ports' }}</span>
          <USwitch
            size="sm"
            :aria-label="isLocalCapture ? 'Local capture' : 'Bridge ports'"
            :model-value="status.running"
            :disabled="!canToggleBridge"
            :loading="starting || stopping || localCaptureBusy"
            @update:model-value="onToggleBridge"
          />
        </div>
      </div>

      <div class="flex min-h-0 flex-col overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
        <div class="flex flex-col gap-0.5 border-b border-default px-4 py-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-medium text-highlighted">Traffic</p>
            <UButton color="neutral" variant="ghost" size="xs" label="Clear" :disabled="packets.length === 0" @click="clearPackets" />
          </div>
          <p v-if="status.running" class="text-xs text-muted">{{ bridgeDiagnostics }}</p>
        </div>
        <SerialTrafficList :packets="packets" :empty="emptyTrafficHint" />
      </div>
    </div>
  </div>
</template>