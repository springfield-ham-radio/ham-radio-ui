<script setup lang="ts">
import { SerialPort } from 'tauri-plugin-serialplugin-api';
import { serialPortLabel, serialPortSelectItems, type SerialPortOption } from '~/utils/serial-port-list';
import {
  captureModeFromSettings,
  readSnifferSettings,
  SNIFFER_SETTINGS_CHANGED_EVENT,
  snifferHttpUrl,
  snifferLocationSummary,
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
  joinSnifferInstallPath,
  localSnifferPairStatus,
  resolveLocalCaptureLogFile,
} from '~/utils/sniffer-local';
import {
  captureFileOpenState,
  canStartLocalCapture,
  localCaptureStartDisabledReason,
  localCaptureStatusLine,
  localSnifferConnectionBadge,
  pickDefaultSnifferRadioPort,
  requireWindowsComPair,
  WINDOWS_COM_APP_PORT_PLACEHOLDER,
  WINDOWS_COM_SNIFFER_PORT_PLACEHOLDER,
  readRememberedSnifferRadioPort,
  readSnifferCaptureSerialPrefs,
  SNIFFER_CAPTURE_SERIAL_KEY,
  shouldShowLocalUnreachableBanner,
  useSnifferCaptureSession,
  useSnifferLocalCaptureState,
  writeRememberedSnifferRadioPort,
  writeSnifferCaptureSerialPrefs,
} from '~/utils/sniffer-local-capture';
import {
  SNIFFER_MIN_BAUD_FOLLOW_VERSION,
  SNIFFER_MIN_CAPTURE_VERSION,
  snifferMeetsMinimumVersion,
  snifferVersionTooOldForLocalCapture,
} from '~/utils/sniffer-version';
import { isSnifferBaudApiUnsupported, registerSnifferBaudFollow } from '~/utils/sniffer-baud-follow';
import { fetchRemoteSnifferCapture } from '~/utils/sniffer-remote';
import { classifySerialPath } from '~/utils/sniffer-local';
import { readSerialPortSettings } from '~/utils/serial-port-settings';
import {
  applyOptionalCardSerialPrefill,
  resolveActiveRadioConfiguration,
} from '~/utils/sniffer-card-serial-prefill';

const baudRateItems = [
  { label: '9600', value: 9600 },
  { label: '19200', value: 19200 },
  { label: '38400', value: 38400 },
  { label: '57600', value: 57600 },
  { label: '115200', value: 115200 },
];

const snifferSettings = ref(readSnifferSettings());
const captureMode = computed(() => captureModeFromSettings(snifferSettings.value));
const { vendorPort, capturing: localCapturing } = useSnifferLocalCaptureState();
const { markCaptureActive, syncCapturingFromBridgeStatus, clearCaptureSession } = useSnifferCapture();
const {
  appPortPath,
  snifferComputerPath,
  lastCaptureLogFile,
  lastCaptureLogFileMode,
  lastSnifferProcessLog,
} = useSnifferCaptureSession();

const computerPort = ref<string>();
const radioPort = ref<string>();
const manualComputerPort = ref('');
const initialSerialPrefs = readSnifferCaptureSerialPrefs();
const baudRate = ref(initialSerialPrefs.baudRate);
const rts = ref(initialSerialPrefs.rts);
const dtr = ref(initialSerialPrefs.dtr);
const comAppPort = ref(snifferSettings.value.comAppPort ?? '');
const comSnifferPort = ref(snifferSettings.value.comSnifferPort ?? '');

const { activeRadioId, getRadioConfiguration } = useRadio();
const radioConfig = computed(() => resolveActiveRadioConfiguration(activeRadioId.value, getRadioConfiguration));

function persistCaptureSerialPrefs(): void {
  writeSnifferCaptureSerialPrefs({
    baudRate: baudRate.value,
    rts: rts.value,
    dtr: dtr.value,
  });
}

function applyOptionalCardSerialHint(): void {
  const hasPersistedPrefs =
    import.meta.client && Boolean(localStorage.getItem(SNIFFER_CAPTURE_SERIAL_KEY));

  applyOptionalCardSerialPrefill({
    config: radioConfig.value,
    captureRunning: status.value.running,
    hasPersistedCaptureSerialPrefs: hasPersistedPrefs,
    apply: (hint) => {
      baudRate.value = hint.baudRate;
      rts.value = hint.rts;
      dtr.value = hint.dtr;
      persistCaptureSerialPrefs();
    },
  });
}

const {
  reachable,
  snifferVersion,
  status,
  ports,
  portsPending,
  packets,
  baudMarkers,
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
  releasePageWatch,
  connect,
} = useSniffer({
  captureMode: () => captureMode.value,
  localPort: () => snifferSettings.value.port,
});

const isLocalCapture = computed(() => captureMode.value === 'local');
const isDesktop = computed(() => isTauriRuntime());
const isWindows = ref(false);

const localRadioPortsError = ref('');
const localCaptureAttempted = ref(false);

const connectionLabel = computed(() => {
  if (isLocalCapture.value) {
    return localSnifferConnectionBadge({
      bridgeRunning: status.value.running,
      reachable: reachable.value,
      radioPortSelected: Boolean(radioPort.value?.trim()),
    }).label;
  }

  return reachable.value ? 'Connected' : 'Disconnected';
});

const connectionBadgeColor = computed(() => {
  if (isLocalCapture.value) {
    return localSnifferConnectionBadge({
      bridgeRunning: status.value.running,
      reachable: reachable.value,
      radioPortSelected: Boolean(radioPort.value?.trim()),
    }).color;
  }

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

  const radioBaud = status.value.radioBaudRate ?? status.value.baudRate;
  const computerBaud = status.value.computerBaudRate ?? status.value.baudRate;

  if (radioBaud !== undefined) {
    parts.push(`radio ${radioBaud}`);
  }

  if (computerBaud !== undefined && computerBaud !== radioBaud) {
    parts.push(`computer ${computerBaud}`);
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

const localCaptureDisabledReason = computed(() => {
  if (!isLocalCapture.value) {
    return undefined;
  }

  return localCaptureStartDisabledReason({
    bridgeRunning: status.value.running,
    busy: starting.value || stopping.value || localCaptureBusy.value,
    radioPort: radioPort.value,
    comAppPort: comAppPort.value,
    comSnifferPort: comSnifferPort.value,
    isWindows: isWindows.value,
  });
});

const localCaptureIdleStatusLine = computed(() =>
  localCaptureStatusLine({
    bridgeRunning: status.value.running,
    reachable: reachable.value,
    radioPortSelected: Boolean(radioPort.value?.trim()),
    localCaptureAttempted: localCaptureAttempted.value,
  }),
);

const showSnifferUnreachableAlert = computed(() => {
  if (isLocalCapture.value) {
    return shouldShowLocalUnreachableBanner({
      bridgeRunning: status.value.running,
      reachable: reachable.value,
      localCaptureAttempted: localCaptureAttempted.value,
    });
  }

  return !reachable.value;
});

const localRadioPortsEmptyHint = computed(() => {
  if (!isLocalCapture.value || localRadioPortsPending.value) {
    return undefined;
  }

  if (localRadioPortItems.value.length > 0) {
    return undefined;
  }

  return 'No serial ports found. Plug in and power on the radio, then press refresh.';
});

const lineControlItems = [
  { label: 'Asserted', value: true },
  { label: 'Cleared', value: false },
];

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
const openingCaptureFile = ref(false);

const captureFileButtonState = computed(() =>
  captureFileOpenState({
    mode: captureMode.value,
    running: status.value.running,
    logFile: status.value.logFile,
    localCachedPath: lastCaptureLogFile.value,
    localCachedPathMode: lastCaptureLogFileMode.value,
  }),
);

const baudFollowMayBeUnavailable = computed(() => {
  if (!isLocalCapture.value || !status.value.running) {
    return false;
  }

  if (isSnifferBaudApiUnsupported()) {
    return true;
  }

  if (!snifferVersion.value) {
    return false;
  }

  return !snifferMeetsMinimumVersion(snifferVersion.value, SNIFFER_MIN_BAUD_FOLLOW_VERSION);
});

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
  if (active) {
    localCapturing.value = true;
    markCaptureActive(true);
  }
});

watch(
  () => status.value,
  (next) => {
    syncCapturingFromBridgeStatus(next);
  },
  { deep: true },
);

watch([baudRate, rts, dtr], persistCaptureSerialPrefs);

watch(activeRadioId, () => {
  if (!radioPort.value?.trim()) {
    applyDefaultLocalRadioPort();
  }
});

watch(radioPort, (path) => {
  if (path?.trim()) {
    writeRememberedSnifferRadioPort(path);
  }
});

watch(captureMode, () => {
  void refreshPortLists();
});

function reloadSnifferSettingsFromStorage(): void {
  snifferSettings.value = readSnifferSettings();
}

const snifferLocationLine = computed(() => snifferLocationSummary(snifferSettings.value, snifferVersion.value));

const offlineDescription = computed(() => {
  return `Start the sniffer under Preferences → Sniffer (${snifferHttpUrl(snifferSettings.value)}).`;
});

function applyDefaultLocalRadioPort(): void {
  if (!isLocalCapture.value) {
    return;
  }

  const paths = localRadioPortItems.value.map((item) => item.value);
  const picked = pickDefaultSnifferRadioPort({
    portPaths: paths,
    cardPort: radioConfig.value?.serialConfig.port,
    rememberedPort: readRememberedSnifferRadioPort(),
  });

  if (!picked) {
    return;
  }

  if (!radioPort.value?.trim() || !paths.includes(radioPort.value)) {
    radioPort.value = picked;
  }
}

async function refreshLocalRadioPorts(): Promise<void> {
  localRadioPortsPending.value = true;
  localRadioPortsError.value = '';

  try {
    const available = await SerialPort.available_ports();
    localRadioPortItems.value = serialPortSelectItems(Object.keys(available), readSerialPortSettings());
    applyDefaultLocalRadioPort();
  } catch (error) {
    localRadioPortItems.value = [];
    localRadioPortsError.value = error instanceof Error ? error.message : String(error);
  } finally {
    localRadioPortsPending.value = false;
  }
}

function onRadioPortSelectFocus(): void {
  if (isLocalCapture.value && localRadioPortItems.value.length === 0 && !localRadioPortsPending.value) {
    void refreshLocalRadioPorts();
  }
}

async function refreshPortLists(): Promise<void> {
  if (isLocalCapture.value) {
    await refreshLocalRadioPorts();
    return;
  }

  await refreshPorts();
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

async function registerLocalBaudFollow(vendorPath: string, startBaudRate: number): Promise<void> {
  let canonicalPath: string | undefined;

  if (isDesktop.value) {
    try {
      const classified = await classifySerialPath(vendorPath);
      if (classified.canonical && classified.canonical !== vendorPath) {
        canonicalPath = classified.canonical;
      }
    } catch {
      canonicalPath = undefined;
    }
  }

  registerSnifferBaudFollow({
    baseUrl: `http://127.0.0.1:${snifferSettings.value.port}`,
    vendorPath,
    canonicalPath,
    startBaudRate,
    snifferVersion: snifferVersion.value,
  });
}

async function prepareLocalPaths(): Promise<void> {
  if (!isDesktop.value) {
    throw new Error('Local capture requires the desktop app.');
  }

  const platform = await import('@tauri-apps/plugin-os').then((module) => module.platform());

  if (platform === 'windows') {
    persistComPorts();
    const comPair = requireWindowsComPair({
      comAppPort: comAppPort.value,
      comSnifferPort: comSnifferPort.value,
    });

    appPortPath.value = comPair.comAppPort;
    snifferComputerPath.value = comPair.comSnifferPort;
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
    localCaptureAttempted.value = true;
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
        rts: rts.value,
        dtr: dtr.value,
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
      lastCaptureLogFileMode.value = 'local';
      await registerLocalBaudFollow(appPortPath.value, body.baudRate);
      markCaptureActive(true);
      localCapturing.value = true;
      const { invoke } = await import('@tauri-apps/api/core');
      const installDir = await invoke<string>('expand_user_path', { path: snifferSettings.value.installDirectory });
      lastSnifferProcessLog.value = joinSnifferInstallPath(installDir, 'sniffer.log');
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : String(error);
      clearCaptureSession();
      await destroyLocalSnifferPair().catch(() => undefined);
    } finally {
      localCaptureBusy.value = false;
    }

    return;
  }

  const computer = (computerPort.value ?? manualComputerPort.value.trim()) || undefined;
  try {
    await start(computer, radioPort.value, baudRate.value);
    markCaptureActive(true);
    localCapturing.value = true;
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error);
    clearCaptureSession();
  }
}

async function onStopCapture(): Promise<void> {
  if (isLocalCapture.value) {
    lastCaptureLogFile.value = status.value.logFile ?? lastCaptureLogFile.value;
    if (lastCaptureLogFile.value) {
      lastCaptureLogFileMode.value = 'local';
    }
  }

  await stop();

  if (isLocalCapture.value) {
    await destroyLocalSnifferPair().catch(() => undefined);
  }

  clearCaptureSession();
}

async function onToggleBridge(next: boolean): Promise<void> {
  if (next) {
    await onStartCapture();
    return;
  }

  await onStopCapture();
}

async function openCaptureFile(): Promise<void> {
  if (captureFileButtonState.value.disabled) {
    return;
  }

  if (isLocalCapture.value) {
    const cached =
      lastCaptureLogFileMode.value === 'local' || lastCaptureLogFileMode.value === undefined
        ? lastCaptureLogFile.value
        : undefined;
    const path = cached ?? status.value.logFile;

    if (!path) {
      return;
    }

    await openExternalPath(path);
    return;
  }

  const remoteLogFile = status.value.logFile?.trim();

  if (!remoteLogFile) {
    return;
  }

  openingCaptureFile.value = true;
  errorMessage.value = '';

  try {
    const localPath = await fetchRemoteSnifferCapture(readSnifferSettings(), remoteLogFile);
    lastCaptureLogFile.value = localPath;
    lastCaptureLogFileMode.value = 'remote';
    await openExternalPath(localPath);
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error);
  } finally {
    openingCaptureFile.value = false;
  }
}

async function openProcessLog(): Promise<void> {
  const path = lastSnifferProcessLog.value;
  if (!path) {
    return;
  }

  await openExternalPath(path);
}

const toast = useToast();
const copyingAppPort = ref(false);

async function copyAppPort(): Promise<void> {
  if (!appPortPath.value) {
    return;
  }

  copyingAppPort.value = true;

  try {
    await navigator.clipboard.writeText(appPortPath.value);
    toast.add({ title: 'Copied app port', color: 'success', icon: 'i-lucide-check' });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not copy to the clipboard';
    toast.add({ title: 'Copy failed', description: message, color: 'error', icon: 'i-lucide-circle-alert' });
  } finally {
    copyingAppPort.value = false;
  }
}

function onWindowFocus(): void {
  if (isLocalCapture.value) {
    void refreshLocalRadioPorts();
  }
}

function onDocumentVisible(): void {
  if (document.visibilityState === 'visible' && isLocalCapture.value) {
    void refreshLocalRadioPorts();
  }
}

onMounted(async () => {
  if (isDesktop.value) {
    const { platform } = await import('@tauri-apps/plugin-os');
    isWindows.value = platform() === 'windows';
  }

  snifferSettings.value = readSnifferSettings();
  comAppPort.value = snifferSettings.value.comAppPort ?? '';
  comSnifferPort.value = snifferSettings.value.comSnifferPort ?? '';
  try {
    applyOptionalCardSerialHint();
  } catch {
    // Optional card prefill must not block capture re-attach or listeners.
  }

  startWatching();
  await refreshPortLists();

  if (isDesktop.value) {
    const pairStatus = await localSnifferPairStatus().catch(() => undefined);
    if (pairStatus?.active && pairStatus.vendorPath) {
      vendorPort.value = pairStatus.vendorPath;
      appPortPath.value = pairStatus.vendorPath;
      snifferComputerPath.value = pairStatus.snifferPath ?? '';
      const startBaud =
        status.value.radioBaudRate ?? status.value.baudRate ?? baudRate.value;
      await registerLocalBaudFollow(pairStatus.vendorPath, startBaud);
      markCaptureActive(true);
      localCapturing.value = true;
    }
  }

  syncCapturingFromBridgeStatus(status.value);

  window.addEventListener('focus', onWindowFocus);
  document.addEventListener('visibilitychange', onDocumentVisible);
  window.addEventListener(SNIFFER_SETTINGS_CHANGED_EVENT, reloadSnifferSettingsFromStorage);
});

onBeforeUnmount(() => {
  window.removeEventListener('focus', onWindowFocus);
  document.removeEventListener('visibilitychange', onDocumentVisible);
  window.removeEventListener(SNIFFER_SETTINGS_CHANGED_EVENT, reloadSnifferSettingsFromStorage);
  releasePageWatch();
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
      v-if="showSnifferUnreachableAlert"
      color="warning"
      variant="subtle"
      icon="i-lucide-unplug"
      title="Sniffer is not reachable"
      :description="
        isLocalCapture
          ? errorMessage ||
            `The local sniffer on ${snifferSettings.port ? `127.0.0.1:${snifferSettings.port}` : '127.0.0.1'} is not responding. Try Start capture again or open the process log.`
          : offlineDescription
      "
    />

    <UAlert
      v-if="isLocalCapture && status.running && reachable && baudFollowMayBeUnavailable"
      color="info"
      variant="subtle"
      icon="i-lucide-gauge"
      title="Sniffer baud follow may be unavailable"
      :description="
        isSnifferBaudApiUnsupported()
          ? `This sniffer build does not expose the baud API. Read/Write clone at a higher baud may fail until you run Install under Preferences → Sniffer (${SNIFFER_MIN_BAUD_FOLLOW_VERSION} or newer).`
          : `Installed sniffer ${snifferVersion ?? 'unknown'} may not support live baud changes (needs ${SNIFFER_MIN_BAUD_FOLLOW_VERSION}). Install a newer copy before relying on clone baud switches.`
      "
    />

    <UAlert
      v-if="isLocalCapture && (localCaptureAttempted || status.running) && reachable && versionTooOldForLocal"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="Sniffer update required"
      :description="`Local capture needs sniffer ${SNIFFER_MIN_CAPTURE_VERSION} or newer (installed: ${snifferVersion ?? 'unknown'}). Run Install under Preferences → Sniffer.`"
    />

    <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[minmax(22rem,28rem)_minmax(0,1fr)]">
      <div class="flex h-fit flex-col gap-3 rounded-xl bg-default p-4 shadow-sm ring-1 ring-default">
        <p class="text-xs text-muted">
          <span class="font-medium text-highlighted">Sniffer:</span>
          {{ snifferLocationLine }} ·
          <NuxtLink to="/preferences?section=sniffer" class="text-primary underline">Change in Preferences</NuxtLink>
        </p>

        <template v-if="isLocalCapture">
          <div v-if="isDesktop" class="flex items-end gap-2">
            <UFormField
              label="Radio port"
              description="USB programming cable connected to the radio"
              required
              class="min-w-0 flex-1"
            >
              <USelect
                v-model="radioPort"
                :items="portItems"
                value-key="value"
                placeholder="Select port"
                class="w-full"
                :disabled="status.running || localCaptureBusy"
                @focus="onRadioPortSelectFocus"
              />
            </UFormField>
            <UButton
              color="neutral"
              variant="outline"
              size="md"
              icon="i-lucide-refresh-cw"
              aria-label="Refresh ports"
              title="Refresh ports"
              :loading="portsLoading"
              :disabled="status.running || localCaptureBusy"
              @click="refreshPortLists"
            />
          </div>
          <p v-if="localRadioPortsEmptyHint" class="-mt-1 text-xs text-muted">{{ localRadioPortsEmptyHint }}</p>
          <p v-if="localRadioPortsError" class="-mt-1 text-xs text-error">{{ localRadioPortsError }}</p>

          <p v-if="isDesktop && isWindows" class="text-xs text-muted">
            Install a virtual COM pair (Eltima VSPD or com0com), then enter both COM port names before starting capture.
          </p>
          <div v-if="isDesktop && isWindows" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="App port (Windows COM)" class="w-full">
              <UInput
                v-model="comAppPort"
                :placeholder="WINDOWS_COM_APP_PORT_PLACEHOLDER"
                :disabled="status.running"
                @blur="persistComPorts"
              />
            </UFormField>
            <UFormField label="Sniffer port (Windows COM)" class="w-full">
              <UInput
                v-model="comSnifferPort"
                :placeholder="WINDOWS_COM_SNIFFER_PORT_PLACEHOLDER"
                :disabled="status.running"
                @blur="persistComPorts"
              />
            </UFormField>
          </div>

          <UCollapsible :unmount-on-hide="false" class="flex flex-col gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              size="xs"
              label="Advanced serial settings"
              trailing-icon="i-lucide-chevron-down"
              class="w-fit"
            />
            <template #content>
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <UFormField label="Baud rate" class="w-full">
                  <USelect
                    v-model="baudRate"
                    :items="baudRateItems"
                    value-key="value"
                    class="w-full"
                    :disabled="status.running || localCaptureBusy"
                  />
                </UFormField>
                <UFormField label="RTS" class="w-full">
                  <USelect
                    v-model="rts"
                    :items="lineControlItems"
                    value-key="value"
                    class="w-full"
                    :disabled="status.running || localCaptureBusy"
                  />
                </UFormField>
                <UFormField label="DTR" class="w-full">
                  <USelect
                    v-model="dtr"
                    :items="lineControlItems"
                    value-key="value"
                    class="w-full"
                    :disabled="status.running || localCaptureBusy"
                  />
                </UFormField>
              </div>
            </template>
          </UCollapsible>

          <div class="flex flex-col gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <UButton
                :color="status.running ? 'neutral' : 'primary'"
                :variant="status.running ? 'outline' : 'solid'"
                size="md"
                :icon="status.running ? 'i-lucide-square' : 'i-lucide-play'"
                :label="status.running ? 'Stop capture' : 'Start capture'"
                :aria-label="status.running ? 'Stop capture' : 'Start capture'"
                :loading="starting || stopping || localCaptureBusy"
                :disabled="status.running ? false : !canToggleBridge"
                @click="status.running ? onStopCapture() : onStartCapture()"
              />
              <UBadge v-if="showBridgeBadge" :color="bridgeBadgeColor" variant="subtle" size="sm">
                {{ bridgeLabel }}
              </UBadge>
              <span v-if="!status.running && localCaptureDisabledReason" class="text-xs text-muted">
                {{ localCaptureDisabledReason }}
              </span>
            </div>
            <p class="text-xs text-muted">{{ localCaptureIdleStatusLine }}</p>
          </div>

          <div v-if="appPortPath" class="rounded-lg bg-muted px-3 py-2 text-xs text-muted">
            <div class="flex items-start justify-between gap-2">
              <p class="font-medium text-highlighted">App port (for Read/Write)</p>
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-lucide-copy"
                label="Copy"
                :loading="copyingAppPort"
                @click="copyAppPort"
              />
            </div>
            <p class="mt-1 break-all font-mono">{{ appPortPath }}</p>
          </div>

          <p v-if="status.running" class="text-xs text-muted">{{ bridgeDiagnostics }}</p>

          <UAlert color="neutral" variant="subtle" icon="i-lucide-info" title="Safety">
            <template #description>
              <p class="space-y-1 text-xs">
                While capture runs, the sniffer owns the programming cable. Point HamBench Read/Write at the app port shown above.
                Only one program should open that app port.
                Stopping capture or quitting HamBench tears down the bridge and saves the capture log.
              </p>
            </template>
          </UAlert>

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
              :loading="openingCaptureFile"
              :disabled="captureFileButtonState.disabled"
              @click="openCaptureFile"
            />
            <p v-if="captureFileButtonState.hint" class="w-full text-xs text-muted">
              {{ captureFileButtonState.hint }}
            </p>
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              label="Open process log"
              icon="i-lucide-scroll-text"
              :disabled="!lastSnifferProcessLog"
              @click="openProcessLog"
            />
          </div>
        </template>

        <template v-else>
          <div class="flex min-w-0 items-center gap-2">
            <p class="text-sm font-medium text-highlighted">Bridge</p>
            <UBadge v-if="showBridgeBadge" :color="bridgeBadgeColor" variant="subtle" size="sm">
              {{ bridgeLabel }}
            </UBadge>
          </div>

          <div class="flex items-end gap-2">
            <UFormField
              label="Computer port"
              description="Debug cable between the computer and the sniffer"
              required
              class="min-w-0 flex-1"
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
            <UButton
              color="neutral"
              variant="outline"
              size="md"
              icon="i-lucide-refresh-cw"
              aria-label="Refresh ports"
              title="Refresh ports"
              :loading="portsLoading"
              :disabled="!reachable || status.running"
              @click="refreshPortLists"
            />
          </div>

          <UFormField
            label="Manual computer path"
            description="Optional PTY or COM path when the list omits it"
            class="w-full"
          >
            <UInput v-model="manualComputerPort" placeholder="/tmp/sniffer-computer" :disabled="!reachable || status.running" />
          </UFormField>

          <div class="flex items-end gap-2">
            <UFormField
              label="Radio port"
              description="Programming cable between the sniffer and the radio"
              required
              class="min-w-0 flex-1"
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
            <UButton
              color="neutral"
              variant="outline"
              size="md"
              icon="i-lucide-refresh-cw"
              aria-label="Refresh ports"
              title="Refresh ports"
              :loading="portsLoading"
              :disabled="!reachable || status.running"
              @click="refreshPortLists"
            />
          </div>

          <UFormField label="Baud rate" class="w-full">
            <USelect
              v-model="baudRate"
              :items="baudRateItems"
              value-key="value"
              class="w-full"
              :disabled="!reachable || status.running"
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
              :loading="openingCaptureFile"
              :disabled="captureFileButtonState.disabled"
              @click="openCaptureFile"
            />
            <p v-if="captureFileButtonState.hint" class="w-full text-xs text-muted">
              {{ captureFileButtonState.hint }}
            </p>
          </div>

          <div class="flex items-center justify-between gap-3">
            <span class="text-sm font-medium text-highlighted">Bridge ports</span>
            <USwitch
              size="sm"
              aria-label="Bridge ports"
              :model-value="status.running"
              :disabled="!canToggleBridge"
              :loading="starting || stopping"
              @update:model-value="onToggleBridge"
            />
          </div>
        </template>
      </div>

      <div class="flex min-h-0 flex-col overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
        <div class="flex flex-col gap-0.5 border-b border-default px-4 py-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-medium text-highlighted">Traffic</p>
            <UButton color="neutral" variant="ghost" size="xs" label="Clear" :disabled="packets.length === 0" @click="clearPackets" />
          </div>
          <p v-if="status.running" class="text-xs text-muted">{{ bridgeDiagnostics }}</p>
        </div>
        <SerialTrafficList :packets="packets" :markers="baudMarkers" :empty="emptyTrafficHint" />
      </div>
    </div>
  </div>
</template>