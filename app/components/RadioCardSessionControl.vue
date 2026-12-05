<script setup lang="ts">
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { useCardCatConnectScope } from '~/composables/useCardCatConnect';
import { useRadioWorkspaceTab } from '~/composables/useRadioWorkspaceTab';
import { resolveProgrammingBaudRate } from '~/utils/radio-baud-rate';
import {
  CARD_CONNECT_MODE_LABEL,
  type CardConnectMode,
  cardConnectActionLabel,
  cardConnectModesForRadio,
  cardConnectUsesModeMenu,
} from '~/utils/card-connect-modes';
import { CAT_SESSION_HELP, catCardConnectionStatus } from '~/utils/radio-card-cat-status';
import { requestMenuCaptureStopSession, useMenuCaptureStopSessionState } from '~/utils/menu-capture-stop-session';

const props = defineProps<{
  radioId: string;
  radioModel?: string;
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
} = useRadio();
const { cardById, setCatPort } = useRadioBoard();
const { radioById, rememberSavedRadioPort } = useSavedRadios();
const { liveRadios, connect, disconnect, lockedPorts, error: catError } = useCat();
const { radioWorkspaceTabFor } = useRadioWorkspaceTab();
const {
  connectingForCard,
  connectFailedForCard,
  beginConnectAttempt,
  markConnectFailed,
  clearConnectAttempt,
} = useCardCatConnectScope(() => props.radioId);

const savedRadio = computed(
  () => radioById(props.radioId) ?? (props.guest ? cardById(props.radioId)?.guest : undefined),
);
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
    return [];
  }

  return liveRadios.value.filter((radio) => radio.port === port);
});

const menuCaptureOnCard = computed(() => menuCaptureActive(props.radioId));
const cardConnected = computed(() => visibleLiveRadios.value.length > 0);

const connectionStatus = computed(() =>
  catCardConnectionStatus({
    menuCaptureActive: menuCaptureOnCard.value,
    cardHasRadioId: true,
    visibleLiveCount: visibleLiveRadios.value.length,
    connectingForCard: connectingForCard.value,
    connectFailedForCard: connectFailedForCard.value,
  }),
);

const workspaceTab = computed(() => radioWorkspaceTabFor(props.radioId) ?? 'channels');

const connectModes = computed(() =>
  cardConnectModesForRadio({
    supportsCat: supportsCat.value,
  }),
);

const showConnect = computed(() => {
  if (cloneOnly.value || menuCaptureOnCard.value || cardConnected.value) {
    return false;
  }

  if (connectModes.value.length === 0) {
    return false;
  }

  if (workspaceTab.value === 'aprs' || workspaceTab.value === 'packet') {
    return false;
  }

  return true;
});

const connectActionLabel = computed(() =>
  cardConnectActionLabel({ workspaceTab: workspaceTab.value, modes: connectModes.value }),
);

const connectModeMenuVisible = computed(() =>
  cardConnectUsesModeMenu(connectModes.value, workspaceTab.value),
);

const connectModeMenuItems = computed(() => [
  connectModes.value.map((mode) => ({
    label: CARD_CONNECT_MODE_LABEL[mode],
    onSelect: () => onPickConnectMode(mode),
  })),
]);

const showDisconnect = computed(() => !menuCaptureOnCard.value && cardConnected.value && supportsCat.value);

const { dialogOpen: stopDialogOpen, stopAfterTransfer, openDialogWhenIdle } = useMenuCaptureStopSessionState(
  () => props.radioId,
);

const portOpen = ref(false);

const catHelpVisible = computed(() => showConnect.value || showDisconnect.value);

async function connectSavedRadio(serialPortPath: string): Promise<void> {
  beginConnectAttempt();
  rememberSavedRadioPort(props.radioId, serialPortPath);

  const radio = savedRadio.value;
  const config = boundConfig.value;

  if (!radio || !config) {
    clearConnectAttempt();
    return;
  }

  await connect(serialPortPath, config, resolveProgrammingBaudRate(config.serialConfig, radio.baudRate));

  const connectedOnPort = liveRadios.value.some((entry) => entry.port === serialPortPath);

  if (connectedOnPort && !catError.value) {
    setCatPort(props.radioId, serialPortPath);
    clearConnectAttempt();
    return;
  }

  markConnectFailed();
}

async function disconnectSavedRadio(): Promise<void> {
  const port = boundPort.value ?? visibleLiveRadios.value[0]?.port;

  if (!port) {
    return;
  }

  await disconnect(port);
  setCatPort(props.radioId, undefined);
  clearConnectAttempt();
}

function requestConnect(): void {
  portOpen.value = true;
}

function onPickConnectMode(mode: CardConnectMode): void {
  if (mode === 'cat') {
    requestConnect();
  }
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

    <UDropdownMenu
      v-else-if="showConnect && connectModeMenuVisible"
      :items="connectModeMenuItems"
      :content="{ align: 'end' }"
      :disabled="connectingForCard"
    >
      <UTooltip :text="connectActionLabel ?? 'Connect'" :disabled="compactAction !== true">
        <UButton
          color="primary"
          variant="solid"
          size="sm"
          icon="i-lucide-cable"
          :label="compactAction === true ? undefined : connectActionLabel"
          :aria-label="connectActionLabel"
          :loading="connectingForCard"
        />
      </UTooltip>
    </UDropdownMenu>

    <UTooltip
      v-else-if="showConnect"
      :text="connectActionLabel ?? 'Connect'"
      :disabled="compactAction !== true"
    >
      <UButton
        color="primary"
        variant="solid"
        size="sm"
        icon="i-lucide-cable"
        :label="compactAction === true ? undefined : connectActionLabel"
        :aria-label="connectActionLabel"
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
      :default-port="savedRadio?.serialPort"
      :unavailable-ports="lockedPorts"
      omit-unavailable-ports
      @confirm="connectSavedRadio"
    />
  </div>
</template>

