<script setup lang="ts">
import type { DropdownMenuItem, TabsItem } from '@nuxt/ui';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import { aprsPortMissingMessage, d710AprsFamily } from '~/utils/aprs-d710';
import {
  aprsConnectAction,
  aprsConnectDisabledReason,
  aprsConnectLabel,
  aprsConnectionHeaderHelp,
  aprsConnectionModeMenuVisible,
  aprsConnectionStatusHelp,
  aprsConnectionStatusLine,
  aprsConnectionView,
  effectiveAprsSerialPort,
  aprsDisconnectAction,
  aprsHostAprsModeHint,
  aprsHostEntryGuidance,
  aprsHostModeHintText,
  aprsHostRetryDetectionVisible,
  aprsMonitorSilenceHint,
  aprsRadioTabHeaderBadge,
  aprsStatusBadge,
  nextAprsMonitorQuiet,
  type AprsMonitorQuiet,
  type AprsConnectionMode,
  type AprsTncModeInput,
} from '~/utils/aprs-connection';
import { serialEventHeadline } from '~/utils/aprs-serial-trace';
import {
  aprsFlowControlNote,
  aprsTncFlowControl,
  browserAprsHostFlowStorage,
  clearAprsHostFlowPreference,
} from '~/utils/aprs-host-flow';
import type { AprsHostFlowControl } from '~/utils/aprs-serial-options';
import { aprsConnectBlocked } from '~/utils/cat-memory-transfer';
import { serialPortLabel } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';
import { isSerialPortPathAvailable } from '~/utils/serial-port-reconnect';

const props = defineProps<{
  cardId?: string;
  model?: string;
  radioName?: string;
  tabs?: TabsItem[];
  scrolled?: boolean;
  hostNotice?: string;
}>();

const tab = defineModel<string>('tab');

const monitor = useAprs();
const host = useAprsHost();
const { radioById } = useSavedRadios();
const { configurations } = useRadio();
const { requestedModes, setSelectedMode } = useAprsTncMode();
const route = useRoute();

const tncPreview = computed(() => {
  if (!import.meta.dev || route.query.fixture !== 'aprs-tnc-badge') {
    return undefined;
  }

  return typeof route.query.tnc === 'string' ? route.query.tnc : 'confirmed';
});
const kissFixture = computed(() => import.meta.dev && route.query.fixture === 'aprs-kiss-feed');

const savedRadio = computed(() => (props.cardId ? radioById(props.cardId) : undefined));
const profile = computed(() => {
  const config = configurations.value.find((item) => String(item.id.model) === props.model);
  return aprsReceiveProfile({ config, model: props.model, name: props.radioName ?? savedRadio.value?.name });
});
const snapshot = computed(() => (props.cardId ? monitor.snapshots.value[props.cardId] : undefined));
const hostSnapshot = computed(() => (props.cardId ? host.snapshots.value[props.cardId] : undefined));
const isConnected = computed(() => snapshot.value?.connected === true || tncPreview.value === 'monitor');
const kissListening = computed(() => hostSnapshot.value?.connected === true || (tncPreview.value !== undefined && tncPreview.value !== 'monitor'));
const isConnecting = computed(() => (props.cardId ? monitor.connecting.value[props.cardId] === true : false));
const hostConnecting = computed(() => (props.cardId ? host.connecting.value[props.cardId] === true : false));
const connecting = computed(() => (isConnecting.value || hostConnecting.value) && !tncPreview.value);

const selectedMode = computed<AprsConnectionMode>(() => {
  if (profile.value?.passive === false) {
    return 'host';
  }

  const chosen = props.cardId ? requestedModes.value[props.cardId] : undefined;

  if (chosen) {
    return chosen;
  }

  return profile.value?.host ? 'host' : 'passive';
});
const modeMenuVisible = computed(() => aprsConnectionModeMenuVisible(profile.value?.passive));
const hostSerialLines = computed(() => {
  const hostProfile = profile.value?.host;

  if (!hostProfile) {
    return undefined;
  }

  return {
    dtr: hostProfile.dtr,
    rts: hostProfile.rts,
  };
});
const entryGuidance = computed(() => aprsHostEntryGuidance({
  entryHint: profile.value?.host?.entryHint,
  setup: profile.value?.host?.setup,
}));
const showEntryGuidance = computed(() => {
  if (!entryGuidance.value || profile.value?.host?.link.entry !== 'manual') {
    return false;
  }

  return !connection.value.open || (kissListening.value && hostSnapshot.value?.detectPhase === 'waiting-traffic' && !hostSnapshot.value?.kissConfirmed);
});
const activeMode = computed<AprsConnectionMode>(() => {
  if (kissListening.value) {
    return 'host';
  }

  if (isConnected.value) {
    return 'passive';
  }

  return selectedMode.value;
});
const connection = computed(() => aprsConnectionView({
  mode: activeMode.value,
  passiveOpen: isConnected.value,
  hostOpen: kissListening.value,
  passiveConnecting: isConnecting.value && !tncPreview.value,
  hostConnecting: hostConnecting.value && !tncPreview.value,
  kissConfirmed: tncPreview.value === 'confirmed' || hostSnapshot.value?.kissConfirmed === true,
}));
const tncInput = computed<AprsTncModeInput>(() => {
  const preview = tncPreview.value;
  const live: AprsTncModeInput = {
    open: connection.value.open,
    kissConfirmed: hostSnapshot.value?.kissConfirmed === true,
    detectPhase: hostSnapshot.value?.detectPhase,
    commandPhase: hostSnapshot.value?.commandPhase,
  };

  if (!preview) {
    return live;
  }

  const shown: Record<string, AprsTncModeInput> = {
    monitor: { open: 'passive', kissConfirmed: false, detectPhase: 'idle', commandPhase: 'idle' },
    detecting: { open: 'host', kissConfirmed: false, detectPhase: 'listening', commandPhase: 'idle' },
    command: { open: 'host', kissConfirmed: false, detectPhase: 'entering', commandPhase: 'prompt' },
    waiting: { open: 'host', kissConfirmed: false, detectPhase: 'waiting-traffic', commandPhase: 'restart-sent' },
    confirmed: { open: 'host', kissConfirmed: true, detectPhase: 'waiting-traffic', commandPhase: 'restart-sent' },
    failed: { open: 'host', kissConfirmed: false, detectPhase: 'failed', commandPhase: 'timed-out' },
    aprs: { open: 'host', kissConfirmed: false, detectPhase: 'failed', commandPhase: 'waiting-prompt' },
  };

  return shown[preview] ?? shown.confirmed ?? live;
});
const statusBadge = computed(() => aprsStatusBadge({
  connection: connection.value.badge,
  tnc: tncInput.value,
}));
const headerBadge = computed(() => aprsRadioTabHeaderBadge(
  statusBadge.value,
  connection.value.badge === 'Connected',
));

const aprsSerialPort = computed(() => effectiveAprsSerialPort({
  profile: profile.value,
  aprsSerialPort: savedRadio.value?.aprsSerialPort,
  catSerialPort: savedRadio.value?.serialPort,
}));
const aprsPort = computed(() => aprsSerialPort.value.path);
const aprsBaud = computed(() => savedRadio.value?.aprsBaudRate ?? profile.value?.baudRate ?? 9600);
const portLabel = computed(() => (aprsPort.value ? serialPortLabel(aprsPort.value, readSerialPortSettings().portAliases) : undefined));
const aprsPortDefaultNote = computed(() => (
  aprsSerialPort.value.source === 'cat' && !kissListening.value && !isConnected.value
    ? ' Uses the saved memory/CAT port.'
    : ''
));
const portBusy = computed(() => {
  const path = aprsPort.value;
  const cardId = props.cardId;

  if (!path || !cardId) {
    return false;
  }

  const held = host.cardPorts.value[cardId] ?? monitor.cardPorts.value[cardId];
  return aprsConnectBlocked(monitor.lockedPorts.value, path, held);
});
const connectTooltip = computed(() => {
  if (connection.value.open || connecting.value) {
    return undefined;
  }

  return aprsConnectDisabledReason({
    hasRadio: Boolean(savedRadio.value),
    hasPort: Boolean(aprsPort.value),
    portBusy: portBusy.value,
    hostAvailable: Boolean(profile.value?.host),
    mode: selectedMode.value,
  });
});
const connectLabel = computed(() => aprsConnectLabel(selectedMode.value));
const modeMenu = computed<DropdownMenuItem[][]>(() => [[
  {
    label: 'Host',
    icon: selectedMode.value === 'host' ? 'i-lucide-check' : undefined,
    onSelect: () => chooseMode('host'),
  },
  {
    label: 'Monitor only',
    icon: selectedMode.value === 'passive' ? 'i-lucide-check' : undefined,
    onSelect: () => chooseMode('passive'),
  },
]]);

const savedFlowStorage = browserAprsHostFlowStorage();

if (savedFlowStorage) {
  clearAprsHostFlowPreference(savedFlowStorage);
}

function tncFlow(mode: AprsConnectionMode): AprsHostFlowControl {
  return aprsTncFlowControl({
    declared: profile.value?.host?.flowControl,
    mode: mode === 'host' ? 'host' : 'passive',
    d710Family: d710AprsFamily(props.model, props.radioName ?? savedRadio.value?.name) !== undefined,
  });
}

const effectiveFlow = computed(() => {
  if (kissListening.value && hostSnapshot.value?.connected) {
    return hostSnapshot.value.hostFlow;
  }

  return tncFlow(activeMode.value);
});

const openPortLabel = computed(() => {
  const openPath = kissListening.value ? hostSnapshot.value?.path : isConnected.value ? snapshot.value?.path : undefined;

  return openPath ? serialPortLabel(openPath, readSerialPortSettings().portAliases) : undefined;
});

const statusLine = computed(() =>
  aprsConnectionStatusLine({
    fixtureLine: kissFixture.value && !kissListening.value && !isConnected.value
      ? 'Fixture AX.25 UI frame. Not a radio, and no port was opened.'
      : undefined,
    hasSavedRadio: Boolean(savedRadio.value),
    configuredPortLabel: portLabel.value,
    openPortLabel: openPortLabel.value,
    connecting: connecting.value,
    open: connection.value.open,
    selectedMode: selectedMode.value,
  }),
);

const statusHelp = computed(() =>
  aprsConnectionStatusHelp({
    connection: connection.value,
    configuredPortLabel: portLabel.value,
    baud: aprsBaud.value,
    flowNote: aprsFlowControlNote(effectiveFlow.value),
    portDefaultNote: aprsPortDefaultNote.value,
    monitorNote: profile.value?.monitorNote ?? '',
    detectionHeadline: kissListening.value && hostSnapshot.value?.detectDetail
      ? serialEventHeadline(hostSnapshot.value.detectDetail)
      : undefined,
  }),
);

const hasReceivedAprsText = computed(() => (snapshot.value?.log.length ?? 0) > 0);

if (props.cardId) {
  monitor.watchCard(props.cardId);
  host.watchCard(props.cardId);
}

const quietClocks = useState<Record<string, AprsMonitorQuiet>>('aprs-monitor-quiet', () => ({}));
const nowMs = ref(Date.now());
const passiveMonitorOpen = computed(() => activeMode.value === 'passive' && connection.value.open);

watch(
  () => [props.cardId, passiveMonitorOpen.value, snapshot.value?.log.at(-1)?.id] as const,
  ([cardId, open, lastId]) => {
    if (!cardId) {
      return;
    }

    const current = quietClocks.value[cardId];
    const next = nextAprsMonitorQuiet({
      passiveOpen: open,
      lastLogId: lastId,
      nowMs: Date.now(),
      current,
    });

    if (next === current) {
      return;
    }

    const clocks = { ...quietClocks.value };

    if (next) {
      clocks[cardId] = next;
    } else {
      delete clocks[cardId];
    }

    quietClocks.value = clocks;
    nowMs.value = Date.now();
  },
  { immediate: true },
);

const silenceHint = computed(() => aprsMonitorSilenceHint({
  passiveOpen: passiveMonitorOpen.value,
  nowMs: nowMs.value,
  quietSinceMs: props.cardId ? quietClocks.value[props.cardId]?.quietSinceMs : undefined,
  hasReceivedText: hasReceivedAprsText.value,
}));
const modeHint = computed(() => {
  const hostProfile = profile.value?.host;
  const copy = aprsHostModeHintText({
    aprsModeHint: hostProfile?.aprsModeHint,
    aprsModeLikelyHint: hostProfile?.aprsModeLikelyHint,
    d710: d710AprsFamily(props.model, props.radioName ?? savedRadio.value?.name) !== undefined,
    hasHost: Boolean(hostProfile),
  });

  return aprsHostAprsModeHint({
    open: tncInput.value.open,
    detectPhase: tncInput.value.detectPhase,
    commandPhase: tncInput.value.commandPhase,
    kissConfirmed: tncInput.value.kissConfirmed,
    sawMonitorLine: tncPreview.value === 'aprs' || hostSnapshot.value?.sawMonitorLine === true,
    detectDetail: hostSnapshot.value?.detectDetail,
    hint: copy.hint,
    likelyHint: copy.likelyHint,
  });
});

const headerHelp = computed(() => aprsConnectionHeaderHelp({
  statusHelp: statusHelp.value,
  entryGuidance: showEntryGuidance.value ? entryGuidance.value : undefined,
  silenceHint: silenceHint.value,
  modeHint: modeHint.value,
  hostNotice: props.hostNotice,
}));

let silenceTimer: ReturnType<typeof setInterval> | undefined;

function stopSilenceTimer(): void {
  if (silenceTimer === undefined) {
    return;
  }

  clearInterval(silenceTimer);
  silenceTimer = undefined;
}

watch(passiveMonitorOpen, (open) => {
  stopSilenceTimer();

  if (!open) {
    return;
  }

  silenceTimer = setInterval(() => {
    nowMs.value = Date.now();
  }, 1000);
}, { immediate: true });

onUnmounted(stopSilenceTimer);

function chooseMode(mode: AprsConnectionMode): void {
  if (!props.cardId || connection.value.open || connecting.value || !modeMenuVisible.value) {
    return;
  }

  setSelectedMode(props.cardId, mode);
}

async function onConnect(): Promise<void> {
  if (tncPreview.value || connectTooltip.value) {
    return;
  }

  const cardId = props.cardId;
  const path = aprsPort.value;
  const action = aprsConnectAction({
    mode: selectedMode.value,
    passiveOpen: isConnected.value,
    hostOpen: kissListening.value,
  });

  if (!cardId || !path || action.kind === 'blocked') {
    return;
  }

  try {
    const present = await isSerialPortPathAvailable(path);

    if (!present) {
      if (action.kind === 'open-host') {
        host.unavailable(cardId, aprsPortMissingMessage(path));
      } else {
        monitor.unavailable(cardId, aprsPortMissingMessage(path));
      }

      return;
    }
  } catch {
    // The port list is unavailable outside the desktop shell. Open reports that failure.
  }

  const flow = tncFlow(selectedMode.value);

  if (action.kind === 'open-host') {
    await host.connect(cardId, path, aprsBaud.value, flow, hostSerialLines.value);
    return;
  }

  await monitor.connect(cardId, path, aprsBaud.value, flow);
}

async function onDisconnect(): Promise<void> {
  if (!props.cardId || tncPreview.value) {
    return;
  }

  const action = aprsDisconnectAction({ passiveOpen: isConnected.value, hostOpen: kissListening.value });

  if (action.kind === 'close-passive' || action.kind === 'close-both') {
    await monitor.disconnect(props.cardId);
  }

  if (action.kind === 'close-host' || action.kind === 'close-both') {
    await host.disconnect(props.cardId);
  }
}

function onRetryDetection(): void {
  if (!props.cardId || tncPreview.value) {
    return;
  }

  host.retryDetection(props.cardId);
}

const showRetryDetection = computed(() =>
  kissListening.value && aprsHostRetryDetectionVisible(profile.value?.host?.link.entry),
);
const retryDetectionDisabled = computed(() =>
  hostSnapshot.value?.detectPhase === 'listening'
  || hostSnapshot.value?.detectPhase === 'awaiting-prompt'
  || hostSnapshot.value?.detectPhase === 'entering',
);
</script>

<template>
  <RadioTabHeader
    v-model:tab="tab"
    :status="statusLine"
    :help="headerHelp"
    :badge="headerBadge"
    :tabs="tabs"
    :scrolled="scrolled"
  >
    <template #status>
      <p class="min-w-0 truncate text-sm font-medium text-highlighted" aria-live="polite">
        {{ statusLine }}
        <NuxtLink
          v-if="!connection.open"
          to="/preferences?section=radios"
          class="text-primary underline"
        >Edit in Preferences</NuxtLink>
      </p>
    </template>
    <template #actions="{ compact }">
      <UFieldGroup v-if="!connection.open" size="sm">
        <UTooltip :text="connectTooltip ?? connectLabel" :disabled="!connectTooltip && !compact">
          <span class="group inline-flex">
            <UButton
              color="primary"
              size="sm"
              :label="compact ? undefined : connectLabel"
              :aria-label="connectLabel"
              icon="i-lucide-plug-zap"
              :class="modeMenuVisible ? 'rounded-e-none' : undefined"
              :loading="connecting"
              :disabled="Boolean(connectTooltip)"
              @click="onConnect"
            />
          </span>
        </UTooltip>
        <UDropdownMenu v-if="modeMenuVisible" :items="modeMenu" :content="{ align: 'end' }" :disabled="connecting">
          <span class="group inline-flex">
            <UButton
              color="primary"
              size="sm"
              square
              icon="i-lucide-chevron-down"
              aria-label="Choose connection mode"
              class="rounded-s-none"
              :disabled="connecting"
              :ui="{ base: 'border-s border-white/25' }"
            />
          </span>
        </UDropdownMenu>
      </UFieldGroup>
      <template v-else>
        <UTooltip v-if="showRetryDetection" text="Retry detection" :disabled="!compact">
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-refresh-cw"
            :label="compact ? undefined : 'Retry detection'"
            aria-label="Retry detection"
            :disabled="retryDetectionDisabled"
            @click="onRetryDetection"
          />
        </UTooltip>
        <UTooltip text="Disconnect" :disabled="!compact">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-unplug"
            :label="compact ? undefined : 'Disconnect'"
            aria-label="Disconnect"
            @click="onDisconnect"
          />
        </UTooltip>
      </template>
    </template>
  </RadioTabHeader>
</template>
