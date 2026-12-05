<script setup lang="ts">
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { resolveProgrammingBaudRate } from '~/utils/radio-baud-rate';
import { CAT_SESSION_HELP, catCardConnectionStatus } from '~/utils/radio-card-cat-status';
import { useRadioWorkspaceTabRegistry } from '~/utils/radio-workspace-tab-state';
import { requestMenuCaptureStopSession, useMenuCaptureStopSessionState } from '~/utils/menu-capture-stop-session';

const props = defineProps<{
  radioId: string;
  radioModel?: string;
  serialPort?: string;
  guest?: boolean;
  compactBadge?: boolean;
  compactAction?: boolean;
}>();

const {
  configurations,
  menuCaptureActive,
  cancelTransfer,
  progressOpen,
  progressKind,
  transferInFlight,
  savedRadio: workspaceSavedRadio,
} = useRadio();
const { cardById, setCatPort } = useRadioBoard();
const { radioById, rememberSavedRadioPort } = useSavedRadios();
const {
  liveRadios,
  connecting,
  error,
  failedConnectPort,
  connect,
  disconnect,
  lockedPorts,
} = useCat();
const { activeTabFor, requestActiveTab } = useRadioWorkspaceTabRegistry();

const catConnectingCardId = useState<string | undefined>('cat-connecting-card-id', () => undefined);

const savedRadio = computed(() => radioById(props.radioId) ?? (props.guest ? cardById(props.radioId)?.guest : undefined));
const boundConfig = computed(() => {
  const model = savedRadio.value?.model ?? props.radioModel;

  if (!model) {
    return undefined;
  }

  return configurations.value.find((config) => String(config.id.model) === model);
});
const supportsCat = computed(() => (boundConfig.value ? radioSupportsLiveCat(boundConfig.value) : false));
const cloneOnly = computed(() => Boolean(boundConfig.value) && !supportsCat.value);
const boundPort = computed(() => cardById(props.radioId)?.catPort);

const visibleLiveRadios = computed(() => {
  const port = boundPort.value;

  if (!port) {
    return liveRadios.value.filter((radio) => radio.port === props.serialPort);
  }

  return liveRadios.value.filter((radio) => radio.port === port);
});

const menuCaptureOnCard = computed(() => menuCaptureActive(props.radioId));
const cardConnected = computed(() => visibleLiveRadios.value.length > 0);

const connectingForCard = computed(
  () => connecting.value && catConnectingCardId.value === props.radioId,
);

const connectFailedForCard = computed(() => {
  if (cardConnected.value || connectingForCard.value) {
    return false;
  }

  if (catConnectingCardId.value !== props.radioId && !failedConnectPort.value) {
    return false;
  }

  const attemptedForThisCard =
    catConnectingCardId.value === props.radioId ||
    (failedConnectPort.value !== undefined &&
      (failedConnectPort.value === props.serialPort || failedConnectPort.value === boundPort.value));

  if (!attemptedForThisCard) {
    return false;
  }

  if (!failedConnectPort.value && !error.value) {
    return false;
  }

  return Boolean(error.value) || Boolean(failedConnectPort.value);
});

const connectionStatus = computed(() =>
  catCardConnectionStatus({
    menuCaptureActive: menuCaptureOnCard.value,
    cardHasRadioId: true,
    visibleLiveCount: visibleLiveRadios.value.length,
    cardConnected: cardConnected.value,
    connectingForCard: connectingForCard.value,
    connectFailedForCard: connectFailedForCard.value,
  }),
);

const workspaceTab = computed(() => activeTabFor(props.radioId) ?? 'channels');

const showConnect = computed(() => {
  if (cloneOnly.value || menuCaptureOnCard.value) {
    return false;
  }

  if (!supportsCat.value) {
    return false;
  }

  if (cardConnected.value) {
    return false;
  }

  return workspaceTab.value === 'cat' || supportsCat.value;
});

const showDisconnect = computed(() => !menuCaptureOnCard.value && cardConnected.value && supportsCat.value);

const { dialogOpen: stopDialogOpen, stopAfterTransfer, openDialogWhenIdle } = useMenuCaptureStopSessionState(
  () => workspaceSavedRadio.value?.id,
);

const portOpen = ref(false);

const catHelpVisible = computed(() => showConnect.value || showDisconnect.value);

async function connectSavedRadio(serialPortPath: string): Promise<void> {
  catConnectingCardId.value = props.radioId;
  rememberSavedRadioPort(props.radioId, serialPortPath);

  const radio = savedRadio.value;
  const config = boundConfig.value;

  if (!radio || !config) {
    catConnectingCardId.value = undefined;
    return;
  }

  try {
    await connect(serialPortPath, config, resolveProgrammingBaudRate(config.serialConfig, radio.baudRate));

    if (error.value) {
      requestActiveTab(props.radioId, 'cat');
      return;
    }

    setCatPort(props.radioId, serialPortPath);
  } finally {
    if (!connecting.value) {
      catConnectingCardId.value = undefined;
    }
  }
}

watch(connecting, (value) => {
  if (!value) {
    catConnectingCardId.value = undefined;
  }
});

async function disconnectSavedRadio(): Promise<void> {
  const port = visibleLiveRadios.value[0]?.port ?? boundPort.value;

  if (!port) {
    return;
  }

  await disconnect(port);

  if (boundPort.value === port) {
    setCatPort(props.radioId, undefined);
  }

  catConnectingCardId.value = undefined;
}

function requestConnect(): void {
  portOpen.value = true;
}

function onStopSession(): void {
  requestMenuCaptureStopSession({
    captureBusy: transferInFlight.value,
    progressOpen: progressOpen.value,
    progressKind: progressKind.value,
    cancelTransfer,
    dialogOpen: stopDialogOpen,
    stopAfterTransfer,
    openDialogWhenIdle,
  });
}
</script>

<template>
  <div class="flex shrink-0 items-center gap-2">
    <ConnectionStatusBadge
      v-if="connectionStatus"
      :status="connectionStatus"
      :variant="compactBadge === true ? 'compact' : 'default'"
    />
    <HelpTooltip v-if="catHelpVisible" :text="CAT_SESSION_HELP" class="shrink-0" />

    <UTooltip
      v-if="menuCaptureOnCard"
      :text="compactAction === true ? 'Stop session' : ''"
      :disabled="compactAction !== true"
    >
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-circle-stop"
        :label="compactAction === true ? undefined : 'Stop session'"
        aria-label="Stop session"
        @click="onStopSession"
      />
    </UTooltip>

    <UTooltip v-else-if="showConnect" text="Connect" :disabled="compactAction !== true">
      <UButton
        color="primary"
        variant="solid"
        size="sm"
        icon="i-lucide-cable"
        :label="compactAction === true ? undefined : 'Connect'"
        aria-label="Connect"
        :loading="connectingForCard"
        @click="requestConnect"
      />
    </UTooltip>

    <UTooltip v-else-if="showDisconnect" text="Disconnect" :disabled="compactAction !== true">
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-unplug"
        :label="compactAction === true ? undefined : 'Disconnect'"
        aria-label="Disconnect"
        @click="disconnectSavedRadio"
      />
    </UTooltip>

    <RadioPortDialog
      v-model:open="portOpen"
      title="Connect CAT"
      :description="`Connect ${savedRadio?.name ?? 'this radio'}. The saved port is selected; pick another if this cable is on a different adapter.`"
      confirm-label="Connect"
      :confirm-loading="connectingForCard"
      :default-port="savedRadio?.serialPort ?? serialPort"
      :unavailable-ports="lockedPorts"
      omit-unavailable-ports
      @confirm="connectSavedRadio"
    />
  </div>
</template>