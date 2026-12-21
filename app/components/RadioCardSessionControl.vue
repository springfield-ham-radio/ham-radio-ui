<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import type { AprsConnectionMode } from '~/utils/aprs-connection';
import { useCardCatConnectScope } from '~/composables/useCardCatConnect';
import { useRadioWorkspaceTab } from '~/composables/useRadioWorkspaceTab';
import { resolveProgrammingBaudRate } from '~/utils/radio-baud-rate';
import {
  CARD_CONNECT_MODE_LABEL,
  type CardConnectMode,
  cardConnectActionLabel,
  cardConnectModesForRadio,
  cardConnectUsesModeMenu,
  cardDesiredSessionMode,
  cardLiveSessionMode,
  cardSessionSwitchLabel,
  cardSessionSwitchTargetLabel,
  cardSessionTabConnectable,
} from '~/utils/card-connect-modes';
import { CAT_SESSION_HELP, catCardConnectionStatus } from '~/utils/radio-card-cat-status';
import { requestMenuCaptureStopSession, useMenuCaptureStopSessionState } from '~/utils/menu-capture-stop-session';
import { radioDialogMessage } from '~/utils/radio-dialog-message';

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
const catSetupAlert = computed(() => radioDialogMessage(boundConfig.value, 'cat'));
const aprsProfile = computed(() =>
  aprsReceiveProfile({
    config: boundConfig.value,
    model: savedRadio.value?.model ?? props.radioModel,
    name: savedRadio.value?.name,
  }),
);
const supportsAprs = computed(() => aprsProfile.value !== undefined);
const supportsAprsHost = computed(() => Boolean(aprsProfile.value?.host));
const supportsAprsPassive = computed(() => supportsAprs.value && aprsProfile.value?.passive !== false);
const supportsPacket = computed(() => supportsAprsHost.value);
const cloneOnly = computed(() => Boolean(boundConfig.value) && !supportsCat.value && !supportsAprs.value);
const boundPort = computed(() => cardById(props.radioId)?.catPort);

const visibleLiveRadios = computed(() => {
  const port = boundPort.value;

  if (!port) {
    return [];
  }

  return liveRadios.value.filter((radio) => radio.port === port);
});

const aprs = inject(aprsCardConnectionKey);
if (!aprs) {
  throw new Error('RadioCardSessionControl requires aprsCardConnection from RadioCard');
}

const menuCaptureOnCard = computed(() => menuCaptureActive(props.radioId));
const catLive = computed(() => visibleLiveRadios.value.length > 0);
const aprsLive = computed(() => aprs.sessionOpen);
const liveSessionMode = computed(() => cardLiveSessionMode({ catLive: catLive.value, aprsLive: aprsLive.value }));

const catConnectionStatus = computed(() =>
  catCardConnectionStatus({
    menuCaptureActive: menuCaptureOnCard.value,
    cardHasRadioId: true,
    visibleLiveCount: visibleLiveRadios.value.length,
    connectingForCard: connectingForCard.value,
    connectFailedForCard: connectFailedForCard.value,
  }),
);

const connectionStatus = computed(() => {
  if (menuCaptureOnCard.value) {
    return catConnectionStatus.value;
  }

  if (liveSessionMode.value === 'cat') {
    return catConnectionStatus.value;
  }

  if (liveSessionMode.value === 'aprs') {
    return aprs.connectionStatus.state === 'disconnected' ? undefined : aprs.connectionStatus;
  }

  if (connectingForCard.value || connectFailedForCard.value) {
    return catConnectionStatus.value;
  }

  if (aprs.connecting) {
    return aprs.connectionStatus;
  }

  return undefined;
});

const workspaceTab = computed(() => radioWorkspaceTabFor(props.radioId) ?? 'channels');

const connectModes = computed(() =>
  cardConnectModesForRadio({
    supportsCat: supportsCat.value,
    supportsAprs: supportsAprsHost.value,
    supportsPacket: supportsPacket.value,
    supportsMonitor: supportsAprsPassive.value,
  }),
);

const switchLabel = computed(() =>
  cardSessionSwitchLabel({
    liveMode: liveSessionMode.value,
    workspaceTab: workspaceTab.value,
    monitorOnlySelected: aprs.selectedMode === 'passive',
  }),
);

const showMonitorOnly = computed(() => {
  if (menuCaptureOnCard.value || cloneOnly.value || liveSessionMode.value) {
    return false;
  }

  if (workspaceTab.value !== 'aprs' && workspaceTab.value !== 'packet') {
    return false;
  }

  return aprs.modeMenuVisible;
});

const showConnect = computed(() => {
  if (cloneOnly.value || menuCaptureOnCard.value || switchLabel.value) {
    return false;
  }

  if (liveSessionMode.value) {
    return false;
  }

  const desired = cardDesiredSessionMode(workspaceTab.value);

  if (desired) {
    return cardSessionTabConnectable({
      workspaceTab: workspaceTab.value,
      modes: connectModes.value,
      supportsAprsPassive: supportsAprs.value,
    });
  }

  if (connectModes.value.length === 0) {
    return false;
  }

  return true;
});

const connectOpensCatPort = computed(() => {
  if (!showConnect.value || connectModeMenuVisible.value) {
    return false;
  }

  const desired = cardDesiredSessionMode(workspaceTab.value);

  if (desired === 'cat') {
    return true;
  }

  return desired === undefined && connectModes.value.length === 1 && connectModes.value[0] === 'cat';
});

const connectUsesAprs = computed(() => showConnect.value && !connectModeMenuVisible.value && !connectOpensCatPort.value);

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

const showDisconnect = computed(() => {
  if (menuCaptureOnCard.value || switchLabel.value) {
    return false;
  }

  if (liveSessionMode.value === 'cat') {
    return catLive.value && supportsCat.value;
  }

  if (liveSessionMode.value === 'aprs') {
    return aprsLive.value;
  }

  return false;
});

const switchDialogOpen = ref(false);

const { dialogOpen: stopDialogOpen, stopAfterTransfer, openDialogWhenIdle } = useMenuCaptureStopSessionState(
  () => props.radioId,
);

const portOpen = ref(false);

const sessionHelpVisible = computed(
  () => showConnect.value || showDisconnect.value || Boolean(switchLabel.value) || showMonitorOnly.value,
);

const sessionHelpText = computed(() => {
  if (workspaceTab.value === 'cat' || (liveSessionMode.value === 'cat' && workspaceTab.value !== 'aprs')) {
    return CAT_SESSION_HELP;
  }

  if (supportsAprs.value) {
    return aprs.headerHelp ?? 'APRS COM session on this radio.';
  }

  return CAT_SESSION_HELP;
});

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
  if (connectOpensCatPort.value) {
    portOpen.value = true;
    return;
  }

  const singleMode = !connectModeMenuVisible.value && connectModes.value.length === 1
    ? connectModes.value[0]
    : undefined;

  if (singleMode === 'monitor') {
    void connectAprsSession('passive');
    return;
  }

  void connectAprsSession();
}

async function connectAprsSession(mode?: AprsConnectionMode): Promise<void> {
  await aprs.connectAprs(mode);
}

async function disconnectLiveSession(): Promise<void> {
  if (liveSessionMode.value === 'cat') {
    await disconnectSavedRadio();
    return;
  }

  await aprs.disconnectAprs();
}

function onPickConnectMode(mode: CardConnectMode): void {
  if (mode === 'cat') {
    portOpen.value = true;
    return;
  }

  if (mode === 'monitor') {
    void connectAprsSession('passive');
    return;
  }

  void connectAprsSession('host');
}

function requestSwitchSession(): void {
  switchDialogOpen.value = true;
}

async function confirmSwitchSession(): Promise<void> {
  switchDialogOpen.value = false;

  if (liveSessionMode.value === 'cat') {
    await disconnectSavedRadio();
    const mode: AprsConnectionMode =
      workspaceTab.value === 'aprs' && aprs.selectedMode === 'passive' ? 'passive' : 'host';
    await connectAprsSession(mode);
    return;
  }

  if (liveSessionMode.value === 'aprs') {
    await aprs.disconnectAprs();
    portOpen.value = true;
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
  <div class="v4-session-actions flex shrink-0 items-center gap-2">
    <ConnectionStatusBadge
      v-if="connectionStatus"
      :status="connectionStatus"
      :variant="compactBadge === true ? 'compact' : 'default'"
    />
    <HelpTooltip v-if="sessionHelpVisible" :text="sessionHelpText" class="shrink-0" />

    <UTooltip
      v-if="menuCaptureOnCard"
      :text="compactAction === true ? 'Stop session' : ''"
      :disabled="compactAction !== true"
    >
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        class="v4-control-8"
        icon="i-lucide-circle-stop"
        :label="compactAction === true ? undefined : 'Stop session'"
        aria-label="Stop session"
        @click="onStopSession"
      />
    </UTooltip>

    <USwitch
      v-if="showMonitorOnly"
      :model-value="aprs.selectedMode === 'passive'"
      label="Monitor only"
      :disabled="aprs.connecting"
      class="shrink-0"
      @update:model-value="aprs.onMonitorOnly"
    />

    <UTooltip
      v-if="switchLabel"
      :text="switchLabel"
      :disabled="compactAction !== true"
    >
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        class="v4-control-8"
        icon="i-lucide-arrow-left-right"
        :label="compactAction === true ? undefined : switchLabel"
        :aria-label="switchLabel"
        @click="requestSwitchSession"
      />
    </UTooltip>

    <UDropdownMenu
      v-if="!menuCaptureOnCard && !switchLabel && showConnect && connectModeMenuVisible"
      :items="connectModeMenuItems"
      :content="{ align: 'end' }"
      :disabled="connectingForCard || aprs.connecting"
    >
      <UTooltip :text="connectActionLabel ?? 'Connect'" :disabled="compactAction !== true">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          class="v4-control-8"
          icon="i-lucide-cable"
          :label="compactAction === true ? undefined : connectActionLabel"
          :aria-label="connectActionLabel"
          :loading="connectingForCard || aprs.connecting"
        />
      </UTooltip>
    </UDropdownMenu>

    <UTooltip
      v-else-if="!menuCaptureOnCard && !switchLabel && showConnect"
      :text="connectActionLabel ?? 'Connect'"
      :disabled="compactAction !== true"
    >
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        class="v4-control-8"
        icon="i-lucide-cable"
        :label="compactAction === true ? undefined : connectActionLabel"
        :aria-label="connectActionLabel"
        :loading="connectUsesAprs ? aprs.connecting : connectingForCard"
        :disabled="connectUsesAprs && Boolean(aprs.connectTooltip)"
        @click="requestConnect"
      />
    </UTooltip>

    <UButton
      v-if="!menuCaptureOnCard && !switchLabel && showDisconnect"
      color="success"
      variant="outline"
      size="sm"
      icon="i-lucide-check"
      :label="compactAction === true ? undefined : 'Connected'"
      class="v4-session-connected v4-control-8 pointer-events-none"
      aria-disabled="true"
      tabindex="-1"
    />

    <UTooltip v-if="!menuCaptureOnCard && !switchLabel && showDisconnect" text="Disconnect" :disabled="compactAction !== true">
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        class="v4-control-8"
        icon="i-lucide-unplug"
        :label="compactAction === true ? undefined : 'Disconnect'"
        aria-label="Disconnect"
        @click="disconnectLiveSession"
      />
    </UTooltip>

    <RadioPortDialog
      v-model:open="portOpen"
      title="Connect CAT"
      :description="`Connect ${savedRadio?.name ?? 'this radio'}. The saved port is selected; pick another if this cable is on a different adapter.`"
      :setup-alert="catSetupAlert"
      confirm-label="Connect"
      :confirm-loading="connectingForCard"
      :default-port="savedRadio?.serialPort"
      :unavailable-ports="lockedPorts"
      omit-unavailable-ports
      @confirm="connectSavedRadio"
    />

    <UModal v-model:open="switchDialogOpen">
      <template #content>
        <div class="flex flex-col gap-4 p-4">
          <h2 class="text-lg font-semibold text-highlighted">Switch session mode?</h2>
          <p class="text-sm text-muted">
            This ends the current session on this port, then starts
            {{ cardSessionSwitchTargetLabel(switchLabel) }}.
          </p>
          <div class="flex justify-end gap-2">
            <UButton color="neutral" variant="outline" label="Cancel" @click="switchDialogOpen = false" />
            <UButton color="primary" :label="switchLabel ?? 'Switch'" @click="confirmSwitchSession" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
