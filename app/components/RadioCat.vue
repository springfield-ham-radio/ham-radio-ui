<script setup lang="ts">
import { inject } from 'vue';
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { contactAntennaLabel } from '~/utils/antenna-station';
import { stationLogDraftFromCatVfo } from '~/utils/cat-log-draft';
import {
  CAT_TUNING_STEPS_HZ,
  CAT_TUNING_STEP_LABELS,
  CAT_POLL_INTERVAL_MS,
  catSubbarStatus,
  nudgeFrequencyHz,
  quickTuneChannels,
  readCatTuningStep,
  writeCatTuningStep,
  type CatTuningStepHz,
} from '~/utils/cat-tuning';
import { catDevFixtureLiveRadio, catDevFixtureSeedPlan } from '~/utils/cat-dev-fixture';
import { landingFixtureEnabled, landingSessionCatSeed, landingSessionPreview } from '~/utils/landing-fixture-guard';
import { useLandingReady } from '~/composables/useLandingReady';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { catShortcutAction } from '~/utils/cat-shortcuts';
import { formatFrequencyMHz } from '~/utils/channel-edit';
import type { CatVfo } from '~/utils/kenwood-cat-session';
import type { RadioConnectionSelection } from '~/composables/useRadioConnectionForm';
import { resolveProgrammingBaudRate } from '~/utils/radio-baud-rate';
import { openCardDebugCatKey } from '~/composables/radio-card-debug-view';
import {
  createBlankStationLogQso,
  type StationLogQsoInput,
} from '~/utils/station-log-db';
import { myCoordinatesFromSavedStation } from '~/utils/station-log-qso-location';
import { useCardCatConnectScope } from '~/composables/useCardCatConnect';
import { useSavedChannels } from '~/composables/useSavedChannels';
import { serialPortLabel } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';
import { radioDialogMessage } from '~/utils/radio-dialog-message';

const props = defineProps<{
  savedRadioId?: string;
}>();

const { configurations, openModulesInstall } = useRadio();
const { channels: libraryChannels, refresh } = useSavedChannels();
const { radioById, rememberSavedRadioPort } = useSavedRadios();
const { cardById, setCatPort } = useRadioBoard();
const { choiceForRadio, identityFor } = useOperatorLicense();
const { antennas, selected: selectedAntenna, selectedStation, stations } = useStationAntennas();
const {
  liveRadios,
  connecting,
  error,
  connected,
  lockedPorts,
  connect,
  disconnect,
  setFrequency,
  setMode,
  setPower,
  setTransmit,
  setControlBand,
  swapVfos,
  seedDevFixture,
} = useCat();
const { createQso } = useStationLog();
const openCardDebugCat = inject(openCardDebugCatKey, () => {});
const aprsCard = inject(aprsCardConnectionKey, null);
const route = useRoute();
const landingFixture = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));
const stepItems = CAT_TUNING_STEPS_HZ.map((value) => ({ label: CAT_TUNING_STEP_LABELS[value], value }));

const connectOpen = ref(false);
const portOpen = ref(false);
const editorOpen = ref(false);
const logDefaults = ref<Partial<StationLogQsoInput>>({});
const focusedBand = ref<0 | 1 | undefined>();
const stepHz = ref<CatTuningStepHz>(12_500);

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
const catSetupAlert = computed(() => radioDialogMessage(boundConfig.value, 'cat'));
const boundPort = computed(() => cardById(props.savedRadioId)?.catPort);
const catConfigs = computed(() => configurations.value.filter((config) => radioSupportsLiveCat(config)));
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

const primaryRadio = computed(() => visibleLiveRadios.value[0]);
const cardConnected = computed(() => visibleLiveRadios.value.length > 0);
const bandControlSupported = computed(() => primaryRadio.value?.status.dualBand ?? false);
const controlVfo = computed(() =>
  primaryRadio.value?.status.vfos.find((vfo) => vfo.band === primaryRadio.value?.status.controlBand),
);
const quickTuneRows = computed(() =>
  quickTuneChannels(libraryChannels.value, controlVfo.value?.frequencyHz ?? 0, 4),
);
const catToolbarStatus = computed(() =>
  catSubbarStatus({
    connected: cardConnected.value,
    dualBand: primaryRadio.value?.status.dualBand,
    pollIntervalMs: CAT_POLL_INTERVAL_MS,
    controlVfo: controlVfo.value,
  }),
);

const kissListening = computed(() => aprsCard?.kissListening === true);
const landingCatReady = useState('landing-radio-cat-ready', () => false);

function seedLandingCatDevFixture(): void {
  const sessionPreview = landingSessionPreview(import.meta.dev, route.query.fixture, route.query.session);
  const seedFromSession = landingSessionCatSeed(sessionPreview);
  if (!landingFixture.value || !props.savedRadioId || (route.query.tab !== 'cat' && !seedFromSession)) {
    return;
  }

  const port = savedRadio.value?.serialPort;
  const plan = catDevFixtureSeedPlan({
    port,
    cardCatPort: boundPort.value,
    livePorts: liveRadios.value.map((radio) => radio.port),
  });

  if (port && plan.bindPort) {
    setCatPort(props.savedRadioId, port);
  }

  if (port && plan.seedRadio) {
    seedDevFixture(catDevFixtureLiveRadio(port));
  }
}
const savedPortLabel = computed(() => {
  const port = savedRadio.value?.serialPort?.trim();

  return port ? serialPortLabel(port, readSerialPortSettings().portAliases) : undefined;
});
const portLabel = computed(() => {
  const port = primaryRadio.value?.port ?? boundPort.value ?? savedRadio.value?.serialPort;

  return port ? serialPortLabel(port, readSerialPortSettings().portAliases) : undefined;
});

const { connectFailedForCard, connectError, connectErrorReport } = useCardCatConnectScope(
  () => props.savedRadioId ?? '',
);

watch(
  () => props.savedRadioId,
  (id) => {
    if (!import.meta.client || !id) {
      return;
    }

    stepHz.value = readCatTuningStep(localStorage, id);
  },
  { immediate: true },
);

watch(stepHz, (value) => {
  if (!import.meta.client || !props.savedRadioId) {
    return;
  }

  writeCatTuningStep(localStorage, props.savedRadioId, value);
});

async function connectSavedRadio(serialPortPath: string): Promise<void> {
  rememberSavedRadioPort(props.savedRadioId, serialPortPath);

  const radio = savedRadio.value;
  const config = boundConfig.value;

  if (!radio || !config || !props.savedRadioId) {
    return;
  }

  await connect(serialPortPath, config, resolveProgrammingBaudRate(config.serialConfig, radio.baudRate));

  if (error.value) {
    openCardDebugCat();
    return;
  }

  setCatPort(props.savedRadioId, serialPortPath);
}

async function disconnectSavedRadio(port: string): Promise<void> {
  await disconnect(port);

  if (props.savedRadioId && boundPort.value === port) {
    setCatPort(props.savedRadioId, undefined);
  }
}

async function onConfirm(selection: RadioConnectionSelection): Promise<void> {
  await connect(selection.serialPortPath, selection.config, selection.baudRate);

  if (error.value) {
    openCardDebugCat();
  }
}

function requestConnect(): void {
  const savedPort = savedRadio.value?.serialPort?.trim();

  if (props.savedRadioId && savedPort) {
    void connectSavedRadio(savedPort);
    return;
  }

  if (props.savedRadioId) {
    portOpen.value = true;
    return;
  }

  connectOpen.value = true;
}

function choosePort(): void {
  portOpen.value = true;
}

function onFrequency(port: string, vfo: CatVfo, frequencyHz: number): void {
  void setFrequency(port, vfo.band, frequencyHz);
}

function onMode(port: string, vfo: CatVfo, mode: string): void {
  void setMode(port, vfo.band, mode);
}

function onPower(port: string, vfo: CatVfo, power: string): void {
  void setPower(port, vfo.band, power);
}

function onTransmit(port: string, transmit: boolean): void {
  void setTransmit(port, transmit);
}

function onSetControl(port: string, band: 0 | 1): void {
  void setControlBand(port, band);
}

function onSwap(port: string): void {
  void swapVfos(port);
}

function onQuickTune(channel: (typeof quickTuneRows.value)[number]): void {
  const port = primaryRadio.value?.port;
  const band = primaryRadio.value?.status.controlBand;

  if (!port || band === undefined || channel.receiveFrequency === undefined) {
    return;
  }

  void setFrequency(port, band, channel.receiveFrequency);

  if (channel.mode) {
    void setMode(port, band, channel.mode);
  }
}

function openLog(vfo: CatVfo): void {
  const identity = identityFor(choiceForRadio(savedRadio.value));
  const draft = stationLogDraftFromCatVfo(vfo);
  const rig = savedRadio.value?.name.trim();
  const myStation = myCoordinatesFromSavedStation(selectedStation.value);
  logDefaults.value = {
    ...createBlankStationLogQso({
      operatorCallsign: identity.callSign,
      stationCallsign: identity.callSign,
      myGridsquare: identity.gridsquare,
      myLatitude: myStation.myLatitude,
      myLongitude: myStation.myLongitude,
    }),
    ...draft,
    myRig: rig || undefined,
    myAntenna: contactAntennaLabel({
      antennas: antennas.value,
      stations: stations.value,
      radio: savedRadio.value,
      adifBand: draft.band,
      selectedStationAntenna: selectedAntenna.value,
    }),
  };
  editorOpen.value = true;
}

async function onSaveContact(payload: StationLogQsoInput & { id?: string }): Promise<void> {
  try {
    await createQso(payload);
    editorOpen.value = false;
  } catch {
    // Toast is shown by the composable.
  }
}

function onCatKeydown(event: KeyboardEvent): void {
  const port = primaryRadio.value?.port;
  const transmitting = primaryRadio.value?.status.transmitting ?? false;
  const action = catShortcutAction(event, { transmitting, focusedBand: focusedBand.value });

  if (action === 'ptt-abort' && port) {
    void setTransmit(port, false);
    return;
  }

  if (!port) {
    return;
  }

  const band = focusedBand.value ?? primaryRadio.value?.status.controlBand;
  const vfo = primaryRadio.value?.status.vfos.find((entry) => entry.band === band);

  if (!vfo || (action !== 'step-down' && action !== 'step-up')) {
    return;
  }

  void setFrequency(
    port,
    vfo.band,
    nudgeFrequencyHz(vfo.frequencyHz, stepHz.value, action === 'step-down' ? -1 : 1),
  );
}

watch(
  () => [landingFixture.value, route.query.tab, cardConnected.value] as const,
  ([landing, tab, connected]) => {
    landingCatReady.value = Boolean(landing && tab === 'cat' && connected);
  },
  { immediate: true },
);

useLandingReady(() => 'radio-cat', () => landingCatReady.value);

onMounted(() => {
  if (import.meta.client) {
    window.addEventListener('keydown', onCatKeydown);
  }

  if (libraryChannels.value.length === 0) {
    void refresh().catch(() => undefined);
  }

});

watch(
  () => [landingFixture.value, route.query.tab, route.query.session, savedRadio.value?.serialPort, props.savedRadioId].join('|'),
  () => {
    seedLandingCatDevFixture();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', onCatKeydown);
  }

  for (const radio of liveRadios.value) {
    if (radio.status.transmitting) {
      void setTransmit(radio.port, false);
    }
  }
});
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden -mx-4 -mt-2">
    <RadioTabToolbar>
      <template #after-tabs>
        <RadioStatusPill
          kind="cat-active"
          :label="cardConnected ? 'CAT Active' : 'CAT Offline'"
          :tone="cardConnected ? 'success' : 'neutral'"
          :title="portLabel ? `CAT · ${portLabel}` : undefined"
        />
        <p v-if="cardConnected" class="min-w-0 truncate text-xs text-muted tabular-nums" aria-live="polite">{{ catToolbarStatus }}</p>
      </template>
      <template #identity>
        <div class="flex shrink-0 items-center gap-2">
          <UButton
            v-if="cardConnected && bandControlSupported"
            color="neutral"
            variant="outline"
            size="xs"
            label="⇄ Swap A↔B"
            :disabled="primaryRadio?.busy || primaryRadio?.status.transmitting"
            @click="primaryRadio && onSwap(primaryRadio.port)"
          />
          <UiSegmented
            v-if="cardConnected"
            v-model="stepHz"
            aria-label="Frequency step"
            :items="stepItems"
          />
          <UButton
            v-if="cardConnected && !savedRadioId"
            color="neutral"
            variant="ghost"
            size="xs"
            icon="i-lucide-unplug"
            label="Disconnect"
            @click="primaryRadio && disconnectSavedRadio(primaryRadio.port)"
          />
        </div>
      </template>
    </RadioTabToolbar>

    <div class="min-h-0 flex-1 overflow-y-auto px-4 pt-3">
      <div class="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-4">
        <UAlert
          v-if="savedRadioId && connectFailedForCard && connectError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-x"
          title="Connect failed"
        >
          <template #description>
            <p class="text-sm">{{ connectError }}</p>
            <SerialConnectionDiagnosisBlock v-if="connectErrorReport" :report="connectErrorReport" />
          </template>
        </UAlert>

        <span v-if="savedRadioId && !boundConfig" class="block text-center text-sm text-muted py-12">
          Install the driver for {{ savedRadio?.name ?? 'this radio' }} under Preferences → Drivers before connecting.
          <UButton class="mt-3" icon="i-lucide-download" color="primary" label="Install drivers" to="/preferences?section=drivers" />
        </span>

        <span v-else-if="savedRadioId && !boundSupportsCat" class="block text-center text-sm text-muted py-12">
          {{ savedRadio?.name ?? 'This radio' }} does not support live CAT. Use the Channels tab to import and write memory.
        </span>

        <span v-else-if="!savedRadioId && !connected && catConfigs.length === 0" class="block text-center text-sm text-muted py-12">
          Live CAT needs a Kenwood module such as TH-F6 or TM-D710A.
          <UButton class="mt-3" icon="i-lucide-download" color="primary" label="Install radios" @click="openModulesInstall()" />
        </span>

        <RadioOfflineConnect
          v-else-if="!cardConnected"
          :radio-name="savedRadio?.name ?? 'radio'"
          :port-label="savedPortLabel"
          :loading="connecting"
          :show-choose-port="Boolean(savedRadioId)"
          description="Connect to control VFO, mode, power, and PTT."
          @connect="requestConnect"
          @choose-port="choosePort"
        />

        <template v-else-if="primaryRadio">
          <CatSessionPanel
            :radio="primaryRadio"
            v-model:step-hz="stepHz"
            :privilege="choiceForRadio(savedRadio)"
            :band-control-supported="bandControlSupported"
            :channels="libraryChannels"
            :kiss-listening="kissListening"
            @frequency="(vfo, hz) => onFrequency(primaryRadio.port, vfo, hz)"
            @mode="(vfo, mode) => onMode(primaryRadio.port, vfo, mode)"
            @power="(vfo, power) => onPower(primaryRadio.port, vfo, power)"
            @transmit="(tx) => onTransmit(primaryRadio.port, tx)"
            @log="openLog"
            @set-control="(band) => onSetControl(primaryRadio.port, band)"
            @focus-band="focusedBand = $event"
          />
          <CatQuickTune :channels="quickTuneRows" :active-frequency-hz="controlVfo?.frequencyHz" @tune="onQuickTune" />
          <CatPrivilegeFooter
            v-if="controlVfo"
            :frequency-hz="controlVfo.frequencyHz"
            :privilege="choiceForRadio(savedRadio)"
          />
        </template>
      </div>
    </div>

    <RadioPortDialog
      v-if="savedRadioId"
      v-model:open="portOpen"
      title="Connect CAT"
      :description="`Connect ${savedRadio?.name ?? 'this radio'}. The saved port is selected; pick another if this cable is on a different adapter.`"
      :setup-alert="catSetupAlert"
      confirm-label="Connect"
      :confirm-loading="connecting"
      :default-port="savedRadio?.serialPort"
      :unavailable-ports="lockedPorts"
      omit-unavailable-ports
      @confirm="connectSavedRadio"
    />

    <RadioConnectionDialog
      v-else
      v-model:open="connectOpen"
      title="Connect CAT"
      description="Choose the serial port for this CAT session."
      confirm-label="Connect"
      :confirm-loading="connecting"
      :filter="radioSupportsLiveCat"
      :unavailable-ports="lockedPorts"
      omit-unavailable-ports
      @confirm="onConfirm"
    />

    <StationLogEditor
      :open="editorOpen"
      :defaults="logDefaults"
      @update:open="editorOpen = $event"
      @save="onSaveContact"
    />
  </div>
</template>
