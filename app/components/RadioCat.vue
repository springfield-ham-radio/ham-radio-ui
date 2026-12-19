<script setup lang="ts">
import { inject } from 'vue';
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { contactAntennaLabel } from '~/utils/antenna-station';
import { stationLogDraftFromCatVfo } from '~/utils/cat-log-draft';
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

const props = defineProps<{
  savedRadioId?: string;
}>();

const { configurations, openModulesInstall } = useRadio();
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
} = useCat();
const { createQso } = useStationLog();
const openCardDebugCat = inject(openCardDebugCatKey, () => {});

const connectOpen = ref(false);
const portOpen = ref(false);
const editorOpen = ref(false);
const transmitMicWarningOpen = ref(true);
const logDefaults = ref<Partial<StationLogQsoInput>>({});
const cardHasRadioId = computed(() => Boolean(props.savedRadioId));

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

const cardConnected = computed(() => visibleLiveRadios.value.length > 0);

const { connectFailedForCard, connectError, connectErrorReport } = useCardCatConnectScope(
  () => props.savedRadioId ?? '',
);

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
  if (props.savedRadioId) {
    portOpen.value = true;
    return;
  }

  connectOpen.value = true;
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

onBeforeUnmount(() => {
  for (const radio of liveRadios.value) {
    if (radio.status.transmitting) {
      void setTransmit(radio.port, false);
    }
  }
});
</script>

<template>
  <!-- -mx-4 and -mt-2 cancel the workspace tab content padding and UTabs gap. -->
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden -mx-4 -mt-2">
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

        <div
          v-if="savedRadioId && !boundConfig"
          class="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center"
        >
          <p class="text-sm text-muted">
            Install the driver for {{ savedRadio?.name ?? 'this radio' }} under Preferences → Drivers before connecting.
          </p>
          <UButton
            icon="i-lucide-download"
            color="primary"
            label="Install drivers"
            to="/preferences?section=drivers"
          />
        </div>

        <div
          v-else-if="savedRadioId && !boundSupportsCat"
          class="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center"
        >
          <p class="text-sm text-muted">
            {{ savedRadio?.name ?? 'This radio' }} does not support live CAT. Use the Channels tab to import and write memory.
          </p>
        </div>

        <div
          v-else-if="!savedRadioId && !connected && catConfigs.length === 0"
          class="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center"
        >
          <p class="text-sm text-muted">
            Live CAT needs a Kenwood module such as TH-F6 or TM-D710A. Clone-only radios such as a Baofeng UV-5R use the Channels tab.
          </p>
          <UButton
            icon="i-lucide-download"
            color="primary"
            label="Install radios"
            @click="openModulesInstall()"
          />
        </div>

        <div
          v-else-if="!cardConnected"
          class="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center"
        >
          <p class="text-sm text-muted">
            <template v-if="savedRadioId">
              Connect {{ savedRadio?.name ?? 'this radio' }} to control VFO, mode, power, and PTT. The saved serial port is selected, and you can choose another.
            </template>
            <template v-else>
              Connect a CAT-capable radio to control VFO, mode, power, and PTT. Open another radio card to use a second cable.
            </template>
          </p>
          <UButton
            v-if="!savedRadioId"
            icon="i-lucide-cable"
            color="primary"
            label="Connect"
            :loading="connecting"
            @click="requestConnect"
          />
        </div>

        <template v-else>
          <UAlert
            v-if="transmitMicWarningOpen"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            title="Transmit keys microphone audio"
            description="CAT TX/RX keys whichever side currently has PTT and sends mic audio, not audio from the DATA port. Hold the transmit button only while you are ready to send."
            close
            @update:open="transmitMicWarningOpen = $event"
          />

          <CatSessionPanel
            v-for="radio in visibleLiveRadios"
            :key="radio.port"
            :radio="radio"
            :show-disconnect="!cardHasRadioId"
            :privilege="choiceForRadio(savedRadio)"
            @disconnect="disconnectSavedRadio(radio.port)"
            @frequency="(vfo, frequencyHz) => onFrequency(radio.port, vfo, frequencyHz)"
            @mode="(vfo, mode) => onMode(radio.port, vfo, mode)"
            @power="(vfo, power) => onPower(radio.port, vfo, power)"
            @transmit="(transmit) => onTransmit(radio.port, transmit)"
            @log="openLog"
          />
        </template>
      </div>
    </div>

    <RadioPortDialog
      v-if="savedRadioId"
      v-model:open="portOpen"
      title="Connect CAT"
      :description="`Connect ${savedRadio?.name ?? 'this radio'}. The saved port is selected; pick another if this cable is on a different adapter.`"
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
      description="Plug the programming cable into the computer, choose the serial port, then plug the cable into the radio PC port. A second radio needs its own cable and port; ports already in a CAT session are not listed."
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