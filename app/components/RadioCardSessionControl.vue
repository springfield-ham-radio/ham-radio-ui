<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue';
import { catDevFixtureLiveRadio, catDevFixtureSeedPlan } from '~/utils/cat-dev-fixture';
import { useRoute } from 'vue-router';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import type { AprsConnectionMode } from '~/utils/aprs-connection';
import { effectiveAprsSerialPort } from '~/utils/aprs-connection';
import { useCardCatConnectScope } from '~/composables/useCardCatConnect';
import { useRadioWorkspaceTab } from '~/composables/useRadioWorkspaceTab';
import { resolveProgrammingBaudRate } from '~/utils/radio-baud-rate';
import {
  type CardConnectMode,
  type CardSessionActionMenuItem,
  cardConnectModesForRadio,
  cardDesiredSessionMode,
  cardLiveSessionMode,
  cardSessionAction,
  cardSessionPortsShared,
  cardSessionSwitchLabel,
  cardSessionSwitchTargetLabel,
  cardSessionTabConnectable,
} from '~/utils/card-connect-modes';
import { cardSessionChips } from '~/utils/card-session-chips';
import {
  landingSessionAprsFixturePort,
  landingSessionCatSeed,
  landingSessionPreview,
} from '~/utils/landing-fixture-guard';
import { requestMenuCaptureStopSession, useMenuCaptureStopSessionState } from '~/utils/menu-capture-stop-session';
import { radioDialogMessage } from '~/utils/radio-dialog-message';

const props = defineProps<{
  radioId: string;
  radioModel?: string;
  guest?: boolean;
  compactBadge?: boolean;
  compactAction?: boolean;
}>();

const route = useRoute();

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
const { liveRadios, connect, disconnect, lockedPorts, error: catError, seedDevFixture } = useCat();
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

const landingSession = computed(() =>
  landingSessionPreview(import.meta.dev, route?.query?.fixture, route?.query?.session),
);

const aprsPortPath = computed(() => {
  if (landingSession.value === 'both' && props.guest) {
    return landingSessionAprsFixturePort();
  }

  return effectiveAprsSerialPort({
    profile: aprsProfile.value,
    aprsSerialPort: savedRadio.value?.aprsSerialPort,
    catSerialPort: savedRadio.value?.serialPort,
  }).path;
});

const portsShared = computed(() =>
  cardSessionPortsShared({
    aprsPath: aprsPortPath.value,
    catSavedPort: savedRadio.value?.serialPort,
    catBoundPort: boundPort.value,
  }) || landingSession.value === 'kiss' || landingSession.value === 'shared',
);

const kissLive = computed(() => aprsLive.value && aprs.kissListening === true);

const sessionChips = computed(() =>
  cardSessionChips({
    shared: portsShared.value,
    supportsCat: supportsCat.value,
    supportsAprs: supportsAprs.value,
    catLive: catLive.value,
    aprsLive: aprsLive.value,
    kissLive: kissLive.value,
    kissConfirmed: aprs.kissConfirmed === true,
    detectPhase: aprs.hostSnapshot?.detectPhase,
    sawMonitorLine: aprs.hostSnapshot?.sawMonitorLine,
    catConnecting: connectingForCard.value,
    aprsConnecting: aprs.connecting,
    catError: connectFailedForCard.value,
    aprsError: aprs.connectionStatus.state === 'error',
    catPortPath: boundPort.value ?? savedRadio.value?.serialPort,
    catBaud: boundConfig.value?.serialConfig
      ? resolveProgrammingBaudRate(boundConfig.value.serialConfig, savedRadio.value?.baudRate)
      : savedRadio.value?.baudRate,
    aprsPortPath: aprsPortPath.value,
    aprsBaud: aprsProfile.value?.baudRate,
    aprsFlowControl: aprsProfile.value?.flowControl,
    aprsProfile: aprsProfile.value,
    aprsHeaderHelpInput: {
      statusHelp: aprs.headerHelp,
      hostNotice: undefined,
    },
    catMessage: boundConfig.value,
  }),
);

const workspaceTab = computed(() => radioWorkspaceTabFor(props.radioId) ?? 'channels');

const connectModes = computed(() =>
  cardConnectModesForRadio({
    supportsCat: supportsCat.value,
    supportsAprs: supportsAprsHost.value,
    supportsPacket: supportsPacket.value,
    supportsMonitor: supportsAprsPassive.value,
  }),
);

const connectDisabledReason = computed(() => aprs.connectTooltip ?? undefined);

const switchLabel = computed(() => {
  if (!portsShared.value) {
    return undefined;
  }

  return cardSessionSwitchLabel({
    liveMode: liveSessionMode.value,
    workspaceTab: workspaceTab.value,
    monitorOnlySelected: aprs.selectedMode === 'passive',
  });
});

const sessionAction = computed(() => {
  if (cloneOnly.value) {
    return undefined;
  }

  return cardSessionAction({
    menuCapture: menuCaptureOnCard.value,
    shared: portsShared.value,
    workspaceTab: workspaceTab.value,
    modes: connectModes.value,
    catLive: catLive.value,
    aprsLive: aprsLive.value,
    catSupported: supportsCat.value,
    aprsSupported: supportsAprs.value,
    monitorOnlySelected: aprs.selectedMode === 'passive',
    switchLabel: switchLabel.value,
    catConnecting: connectingForCard.value,
    aprsConnecting: aprs.connecting,
    connectDisabledReason: connectDisabledReason.value,
  });
});

const monitorOnlyOn = computed(() => aprs.selectedMode === 'passive');

const MONITOR_ONLY_SWITCH_UI = {
  base:
    'w-8 h-[18px] border border-[#7c7c88] bg-[#e3e3e9] dark:border-[#8a8a98] dark:bg-[#3a3a44] data-[state=checked]:bg-[#1d4ed8] data-[state=checked]:border-[#1d4ed8] dark:data-[state=checked]:bg-[#2563eb] dark:data-[state=checked]:border-[#60a5fa] hover:bg-[#d6d6de] hover:border-[#5c5c68] dark:hover:bg-[#46464f] dark:hover:border-[#a1a1ad] data-[state=checked]:hover:bg-[#1e40af] data-[state=checked]:hover:border-[#1e40af] dark:data-[state=checked]:hover:bg-[#3b82f6] dark:data-[state=checked]:hover:border-[#3b82f6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] dark:focus-visible:outline-[#60a5fa]',
  thumb: 'size-3.5 bg-white ring-1 ring-[#7c7c88] dark:bg-[#f4f4f6] dark:ring-0',
  icon: 'text-[#1d4ed8] dark:text-[#2563eb]',
} as const;

const MONITOR_ONLY_TOOLTIP = 'Receive only · writes nothing to the radio';

const showMonitorOnly = computed(() => {
  if (menuCaptureOnCard.value || cloneOnly.value || aprsLive.value || (catLive.value && portsShared.value)) {
    return false;
  }

  if (workspaceTab.value !== 'aprs' && workspaceTab.value !== 'packet') {
    return false;
  }

  return aprs.modeMenuVisible;
});

const switchDialogOpen = ref(false);
const bothDisconnectOpen = ref(false);
const pendingSwitchId = ref<CardSessionActionMenuItem['id'] | undefined>();

const { dialogOpen: stopDialogOpen, stopAfterTransfer, openDialogWhenIdle } = useMenuCaptureStopSessionState(
  () => props.radioId,
);

const portOpen = ref(false);

function actionMenuItems(action: NonNullable<typeof sessionAction.value>): Array<Array<{ label: string; icon?: string; onSelect: () => void }>> {
  if (!action.items?.length) {
    return [];
  }

  return [
    action.items.map((item) => ({
      label: item.label,
      icon: item.icon,
      onSelect: () => onSessionMenuPick(item),
    })),
  ];
}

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

async function connectAprsSession(mode?: AprsConnectionMode): Promise<void> {
  await aprs.connectAprs(mode);
}

async function disconnectCat(): Promise<void> {
  await disconnectSavedRadio();
}

async function disconnectAprs(): Promise<void> {
  await aprs.disconnectAprs();
}

async function disconnectBothSessions(): Promise<void> {
  if (catLive.value) {
    await disconnectCat();
  }

  if (aprsLive.value) {
    await disconnectAprs();
  }
}

async function disconnectForCurrentTab(): Promise<void> {
  const desired = cardDesiredSessionMode(workspaceTab.value);

  if (desired === 'cat') {
    await disconnectCat();
    return;
  }

  if (desired === 'aprs') {
    await disconnectAprs();
    return;
  }

  if (catLive.value && !aprsLive.value) {
    await disconnectCat();
    return;
  }

  if (aprsLive.value && !catLive.value) {
    await disconnectAprs();
    return;
  }

  bothDisconnectOpen.value = true;
}

function onPrimaryAction(): void {
  const action = sessionAction.value;

  if (!action) {
    return;
  }

  if (action.kind === 'stop') {
    onStopSession();
    return;
  }

  if (action.kind === 'connect') {
    if (action.openCatDialog) {
      portOpen.value = true;
      return;
    }

    const mode = action.connectMode;
    if (mode === 'monitor') {
      void connectAprsSession('passive');
      return;
    }

    void connectAprsSession('host');
    return;
  }

  if (action.kind === 'disconnect') {
    void disconnectForCurrentTab();
  }
}

function onSessionMenuPick(item: CardSessionActionMenuItem): void {
  if (item.id === 'disconnect-cat') {
    void disconnectCat();
    return;
  }

  if (item.id === 'disconnect-aprs') {
    void disconnectAprs();
    return;
  }

  if (item.id === 'disconnect-both') {
    bothDisconnectOpen.value = true;
    return;
  }

  if (item.id === 'disconnect') {
    if (portsShared.value) {
      void disconnectBothSessions();
    } else {
      void disconnectForCurrentTab();
    }
    return;
  }

  if (item.id.startsWith('switch-')) {
    pendingSwitchId.value = item.id;
    switchDialogOpen.value = true;
    return;
  }

  if (item.id === 'connect-cat') {
    portOpen.value = true;
    return;
  }

  if (item.id === 'connect-monitor') {
    void connectAprsSession('passive');
    return;
  }

  void connectAprsSession('host');
}

async function confirmSwitchSession(): Promise<void> {
  switchDialogOpen.value = false;

  if (portsShared.value) {
    await disconnectBothSessions();

    if (pendingSwitchId.value === 'switch-cat' || workspaceTab.value === 'cat') {
      portOpen.value = true;
      pendingSwitchId.value = undefined;
      return;
    }

    const mode: AprsConnectionMode =
      pendingSwitchId.value === 'switch-monitor' || (workspaceTab.value === 'aprs' && aprs.selectedMode === 'passive')
        ? 'passive'
        : 'host';
    await connectAprsSession(mode);
    pendingSwitchId.value = undefined;
    return;
  }

  if (liveSessionMode.value === 'cat') {
    await disconnectCat();
    const mode: AprsConnectionMode =
      workspaceTab.value === 'aprs' && aprs.selectedMode === 'passive' ? 'passive' : 'host';
    await connectAprsSession(mode);
    return;
  }

  if (liveSessionMode.value === 'aprs') {
    await disconnectAprs();
    portOpen.value = true;
  }
}

async function confirmDisconnectBoth(): Promise<void> {
  bothDisconnectOpen.value = false;
  await disconnectBothSessions();
}

function onChipDisconnect(chipSession: 'cat' | 'aprs'): void {
  if (chipSession === 'cat') {
    void disconnectCat();
    return;
  }

  if (portsShared.value) {
    void disconnectBothSessions();
    return;
  }

  void disconnectAprs();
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

const primaryVariant = computed(() => (sessionAction.value?.kind === 'connect' || sessionAction.value?.kind === 'connect-menu' ? 'solid' : 'outline'));
const primaryColor = computed(() => (sessionAction.value?.kind === 'connect' || sessionAction.value?.kind === 'connect-menu' ? 'primary' : 'neutral'));

watch(
  () => [landingSession.value, savedRadio.value?.serialPort, boundPort.value, props.radioId].join('|'),
  () => {
    if (!landingSessionCatSeed(landingSession.value) || !savedRadio.value?.serialPort || !props.radioId) {
      return;
    }

    const port = savedRadio.value.serialPort;
    const plan = catDevFixtureSeedPlan({
      port,
      cardCatPort: boundPort.value,
      livePorts: liveRadios.value.map((radio) => radio.port),
    });

    if (plan.bindPort) {
      setCatPort(props.radioId, port);
    }

    if (plan.seedRadio) {
      seedDevFixture(catDevFixtureLiveRadio(port));
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="v4-session-actions flex min-w-0 max-w-full shrink items-center gap-2">
    <RadioSessionChip
      v-for="chip in sessionChips"
      :key="chip.session"
      :chip="chip"
      @disconnect="onChipDisconnect(chip.session)"
    />

    <template v-if="showMonitorOnly">
      <UTooltip :text="MONITOR_ONLY_TOOLTIP" data-test="monitor-only-tooltip">
        <div class="flex shrink-0 items-center gap-2">
          <USwitch
            :model-value="monitorOnlyOn"
            checked-icon="i-lucide-check"
            label="Monitor only"
            :disabled="aprs.connecting"
            class="shrink-0"
            :ui="MONITOR_ONLY_SWITCH_UI"
            data-test="monitor-only"
            @update:model-value="aprs.onMonitorOnly"
          />
          <span
            v-if="monitorOnlyOn"
            class="shrink-0 text-xs text-muted"
            data-test="monitor-rx-only-hint"
          >RX only</span>
        </div>
      </UTooltip>
      <span class="mx-1 h-5 w-px shrink-0 bg-[#c4c4ce] dark:bg-[#4a4a56]" aria-hidden="true" />
    </template>

    <UDropdownMenu
      v-if="sessionAction && (sessionAction.kind === 'disconnect-menu' || sessionAction.kind === 'connect-menu')"
      :items="actionMenuItems(sessionAction)"
      :content="{ align: 'end' }"
      :disabled="sessionAction.disabled"
      data-test="connect-menu"
      :data-disabled="sessionAction.disabled ? 'true' : 'false'"
    >
      <UTooltip :text="sessionAction.label" :disabled="compactAction !== true">
        <UButton
          :color="primaryColor"
          :variant="primaryVariant"
          size="sm"
          class="v4-session-primary v4-control-8"
          :class="{ 'v4-session-primary--solid': primaryVariant === 'solid' }"
          :icon="sessionAction.icon"
          trailing-icon="i-lucide-chevron-down"
          :label="compactAction === true ? undefined : sessionAction.label"
          :aria-label="`${sessionAction.label} menu`"
          aria-haspopup="menu"
          :loading="sessionAction.loading"
          :disabled="sessionAction.disabled"
          data-test="action"
          :data-label="sessionAction.label"
          :data-disabled="sessionAction.disabled ? 'true' : 'false'"
          :data-loading="sessionAction.loading ? 'true' : 'false'"
        />
      </UTooltip>
    </UDropdownMenu>

    <UTooltip
      v-else-if="sessionAction"
      :text="sessionAction.disabledReason ?? sessionAction.label"
      :disabled="compactAction !== true && !sessionAction.disabledReason"
    >
      <UButton
        :color="primaryColor"
        :variant="primaryVariant"
        size="sm"
        class="v4-session-primary v4-control-8"
        :class="{ 'v4-session-primary--solid': primaryVariant === 'solid' }"
        :icon="sessionAction.icon"
        :label="compactAction === true ? undefined : sessionAction.label"
        :aria-label="sessionAction.label"
        :loading="sessionAction.loading"
        :disabled="sessionAction.disabled"
        data-test="action"
        :data-label="sessionAction.label"
        :data-disabled="sessionAction.disabled ? 'true' : 'false'"
        :data-loading="sessionAction.loading ? 'true' : 'false'"
        @click="onPrimaryAction"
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

    <UModal v-model:open="bothDisconnectOpen">
      <template #content>
        <div class="flex flex-col gap-4 p-4">
          <h2 class="text-lg font-semibold text-highlighted">Disconnect both sessions?</h2>
          <p class="text-sm text-muted">
            This stops the live CAT session and the APRS session on this radio.
          </p>
          <div class="flex justify-end gap-2">
            <UButton color="neutral" variant="outline" label="Cancel" @click="bothDisconnectOpen = false" />
            <UButton color="primary" label="Disconnect both" @click="confirmDisconnectBoth" />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
