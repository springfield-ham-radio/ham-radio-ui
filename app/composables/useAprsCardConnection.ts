import { aprsReceiveProfile } from '~/utils/aprs-capability';
import {
  landingFixtureEnabled,
  landingKissTab,
  landingSessionKissPreview,
  landingSessionPreview,
} from '~/utils/landing-fixture-guard';
import { aprsPortMissingMessage, d710AprsFamily } from '~/utils/aprs-d710';
import {
  aprsCardStatus,
  aprsConnectAction,
  aprsConnectDisabledReason,
  aprsConnectionHeaderHelp,
  aprsConnectionModeMenuVisible,
  aprsConnectionStatusHelp,
  aprsConnectionStatusLine,
  aprsDisconnectAction,
  aprsHostAprsModeHint,
  aprsHostEntryGuidance,
  aprsHostModeHintText,
  aprsHostRetryDetectionVisible,
  aprsMonitorSilenceHint,
  aprsStatusBadge,
  effectiveAprsSerialPort,
  nextAprsMonitorQuiet,
  type AprsConnectionMode,
  type AprsMonitorQuiet,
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

export interface AprsCardConnectionOptions {
  fixtureLine?: MaybeRefOrGetter<string | undefined>;
}

/** Shared APRS COM session state for the card row and APRS/Packet tab toolbars. */
export function useAprsCardConnection(
  cardId: MaybeRefOrGetter<string | undefined>,
  model: MaybeRefOrGetter<string | undefined>,
  radioName: MaybeRefOrGetter<string | undefined>,
  options: AprsCardConnectionOptions = {},
) {
  const monitor = useAprs();
  const host = useAprsHost();
  const { radioById } = useSavedRadios();
  const { configurations } = useRadio();
  const { requestedModes, setSelectedMode } = useAprsTncMode();
  const route = useRoute();

  const id = computed(() => toValue(cardId));
  const tncPreview = computed(() => {
    if (
      landingSessionKissPreview(
        landingSessionPreview(import.meta.dev, route.query.fixture, route.query.session),
        route.query.tab,
      )
      || (landingFixtureEnabled(import.meta.dev, route.query.fixture) && landingKissTab(route.query.tab))
    ) {
      return 'confirmed';
    }

    if (!import.meta.dev || route.query.fixture !== 'aprs-tnc-badge') {
      return undefined;
    }

    return typeof route.query.tnc === 'string' ? route.query.tnc : 'confirmed';
  });
  const kissFixture = computed(() => import.meta.dev && route.query.fixture === 'aprs-kiss-feed');

  const savedRadio = computed(() => (id.value ? radioById(id.value) : undefined));
  const profile = computed(() => {
    const config = configurations.value.find((item) => String(item.id.model) === toValue(model));
    return aprsReceiveProfile({
      config,
      model: toValue(model),
      name: toValue(radioName) ?? savedRadio.value?.name,
    });
  });
  const snapshot = computed(() => (id.value ? monitor.snapshots.value[id.value] : undefined));
  const hostSnapshot = computed(() => (id.value ? host.snapshots.value[id.value] : undefined));
  const isConnected = computed(() => snapshot.value?.connected === true || tncPreview.value === 'monitor');
  const kissListening = computed(() => hostSnapshot.value?.connected === true || (tncPreview.value !== undefined && tncPreview.value !== 'monitor'));
  const isConnecting = computed(() => (id.value ? monitor.connecting.value[id.value] === true : false));
  const hostConnecting = computed(() => (id.value ? host.connecting.value[id.value] === true : false));
  const connecting = computed(() => (isConnecting.value || hostConnecting.value) && !tncPreview.value);
  const sessionOpen = computed(() => isConnected.value || kissListening.value);

  const selectedMode = computed<AprsConnectionMode>(() => {
    if (profile.value?.passive === false) {
      return 'host';
    }

    const chosen = id.value ? requestedModes.value[id.value] : undefined;

    if (chosen) {
      return chosen;
    }

    return profile.value?.host ? 'host' : 'passive';
  });
  const modeMenuVisible = computed(() => aprsConnectionModeMenuVisible(profile.value?.passive));

  const activeMode = computed<AprsConnectionMode>(() => {
    if (kissListening.value) {
      return 'host';
    }

    if (isConnected.value) {
      return 'passive';
    }

    return selectedMode.value;
  });

  const aprsCard = computed(() =>
    aprsCardStatus({
      selectedMode: selectedMode.value,
      passiveOpen: isConnected.value,
      hostOpen: kissListening.value,
      passiveConnecting: isConnecting.value && !tncPreview.value,
      hostConnecting: hostConnecting.value && !tncPreview.value,
      kissConfirmed: tncPreview.value === 'confirmed' ? true : undefined,
      host: hostSnapshot.value
        ? {
            kissConfirmed: hostSnapshot.value.kissConfirmed,
            detectPhase: hostSnapshot.value.detectPhase,
            commandPhase: hostSnapshot.value.commandPhase,
          }
        : undefined,
    }),
  );

  const connection = computed(() => aprsCard.value.connection);

  const tncInput = computed<AprsTncModeInput>(() => {
    const preview = tncPreview.value;

    if (!preview) {
      return aprsCard.value.tnc;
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

    return shown[preview] ?? shown.confirmed ?? aprsCard.value.tnc;
  });

  const kissConfirmed = computed(() => tncInput.value.kissConfirmed === true);

  const connectionStatus = computed(() =>
    tncPreview.value
      ? aprsStatusBadge({ connection: connection.value.badge, tnc: tncInput.value })
      : aprsCard.value.status,
  );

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
    const currentId = id.value;

    if (!path || !currentId) {
      return false;
    }

    const held = host.cardPorts.value[currentId] ?? monitor.cardPorts.value[currentId];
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

  const savedFlowStorage = browserAprsHostFlowStorage();

  if (savedFlowStorage) {
    clearAprsHostFlowPreference(savedFlowStorage);
  }

  function tncFlow(mode: AprsConnectionMode): AprsHostFlowControl {
    return aprsTncFlowControl({
      declared: profile.value?.host?.flowControl,
      mode: mode === 'host' ? 'host' : 'passive',
      d710Family: d710AprsFamily(toValue(model), toValue(radioName) ?? savedRadio.value?.name) !== undefined,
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
      fixtureLine: toValue(options.fixtureLine) ?? (kissFixture.value && !kissListening.value && !isConnected.value
        ? 'Fixture AX.25 UI frame. Not a radio, and no port was opened.'
        : undefined),
      hasSavedRadio: Boolean(savedRadio.value),
      configuredPortLabel: portLabel.value,
      openPortLabel: openPortLabel.value,
      connecting: connecting.value,
      open: connection.value.open,
      selectedMode: selectedMode.value,
    }),
  );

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

  const monitorSerialLines = computed(() => {
    const receive = profile.value;

    if (!receive || (receive.dtr === undefined && receive.rts === undefined)) {
      return undefined;
    }

    return {
      dtr: receive.dtr,
      rts: receive.rts,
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

  watch(
    () => id.value,
    (currentId) => {
      if (!currentId) {
        return;
      }

      monitor.watchCard(currentId);
      host.watchCard(currentId);
    },
    { immediate: true },
  );

  const quietClocks = useState<Record<string, AprsMonitorQuiet>>('aprs-monitor-quiet', () => ({}));
  const nowMs = ref(Date.now());
  const passiveMonitorOpen = computed(() => activeMode.value === 'passive' && connection.value.open);

  watch(
    () => [id.value, passiveMonitorOpen.value, snapshot.value?.log.at(-1)?.id] as const,
    ([currentId, open, lastId]) => {
      if (!currentId) {
        return;
      }

      const current = quietClocks.value[currentId];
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
        clocks[currentId] = next;
      } else {
        delete clocks[currentId];
      }

      quietClocks.value = clocks;
      nowMs.value = Date.now();
    },
    { immediate: true },
  );

  const silenceHint = computed(() => aprsMonitorSilenceHint({
    passiveOpen: passiveMonitorOpen.value,
    nowMs: nowMs.value,
    quietSinceMs: id.value ? quietClocks.value[id.value]?.quietSinceMs : undefined,
    hasReceivedText: hasReceivedAprsText.value,
  }));

  const modeHint = computed(() => {
    const hostProfile = profile.value?.host;
    const copy = aprsHostModeHintText({
      aprsModeHint: hostProfile?.aprsModeHint,
      aprsModeLikelyHint: hostProfile?.aprsModeLikelyHint,
      d710: d710AprsFamily(toValue(model), toValue(radioName) ?? savedRadio.value?.name) !== undefined,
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

  function onMonitorOnly(enabled: boolean): void {
    if (!id.value || connection.value.open || connecting.value || !modeMenuVisible.value) {
      return;
    }

    setSelectedMode(id.value, enabled ? 'passive' : 'host');
  }

  async function connectAprs(modeOverride?: AprsConnectionMode): Promise<void> {
    const mode = modeOverride ?? selectedMode.value;

    if (tncPreview.value) {
      return;
    }

    const disabledReason = aprsConnectDisabledReason({
      hasRadio: Boolean(savedRadio.value),
      hasPort: Boolean(aprsPort.value),
      portBusy: portBusy.value,
      hostAvailable: Boolean(profile.value?.host),
      mode,
    });

    if (disabledReason) {
      return;
    }

    const currentId = id.value;
    const path = aprsPort.value;
    const action = aprsConnectAction({
      mode,
      passiveOpen: isConnected.value,
      hostOpen: kissListening.value,
    });

    if (!currentId || !path || action.kind === 'blocked') {
      return;
    }

    try {
      const present = await isSerialPortPathAvailable(path);

      if (!present) {
        if (action.kind === 'open-host') {
          host.unavailable(currentId, aprsPortMissingMessage(path));
        } else {
          monitor.unavailable(currentId, aprsPortMissingMessage(path));
        }

        return;
      }
    } catch {
      // The port list is unavailable outside the desktop shell. Open reports that failure.
    }

    const flow = tncFlow(mode);

    if (action.kind === 'open-host') {
      await host.connect(currentId, path, aprsBaud.value, flow, hostSerialLines.value);
      return;
    }

    await monitor.connect(currentId, path, aprsBaud.value, flow, monitorSerialLines.value);
  }

  async function disconnectAprs(): Promise<void> {
    if (!id.value || tncPreview.value) {
      return;
    }

    const action = aprsDisconnectAction({ passiveOpen: isConnected.value, hostOpen: kissListening.value });

    if (action.kind === 'close-passive' || action.kind === 'close-both') {
      await monitor.disconnect(id.value);
    }

    if (action.kind === 'close-host' || action.kind === 'close-both') {
      await host.disconnect(id.value);
    }
  }

  function onRetryDetection(): void {
    if (!id.value || tncPreview.value) {
      return;
    }

    host.retryDetection(id.value);
  }

  const showRetryDetection = computed(() =>
    kissListening.value && aprsHostRetryDetectionVisible(profile.value?.host?.link.entry),
  );
  const retryDetectionDisabled = computed(() =>
    hostSnapshot.value?.detectPhase === 'listening'
    || hostSnapshot.value?.detectPhase === 'awaiting-prompt'
    || hostSnapshot.value?.detectPhase === 'entering',
  );

  return {
    profile,
    connection,
    connecting,
    sessionOpen,
    selectedMode,
    modeMenuVisible,
    connectionStatus,
    connectTooltip,
    portLabel,
    connectAprs,
    disconnectAprs,
    onMonitorOnly,
    statusLine,
    headerHelp,
    showRetryDetection,
    retryDetectionDisabled,
    onRetryDetection,
    hostSnapshot,
    snapshot,
    kissListening,
    kissConfirmed,
    isConnected,
  };
}
