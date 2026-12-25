<script setup lang="ts">
import { listSerialPorts, type SerialPortHardware } from '~/utils/serial-port-info';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import { isKissOnlyAprsProfile } from '~/utils/aprs-connection';
import { aprsSerialPortMenuItems } from '~/utils/aprs-port-select';
import {
  defaultProgrammingBaudRate,
  listedProgrammingBaudRates,
  programmingBaudRateSelectItems,
  shouldSelectProgrammingBaudRate,
} from '~/utils/radio-baud-rate';
import { serialPortLabel, serialPortOption, serialPortSelectItems } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';
import {
  antennaIsAtStation,
  formatStationLocation,
  stationAntennaIdsUsedByRadio,
} from '~/utils/antenna-station';
import {
  defaultNewSavedRadioStationId,
  draftFromSavedRadio,
  NO_STATION_VALUE,
  resolveSavedRadioStationDraft,
  savedRadioDraftHasIssues,
  savedRadioDraftIssues,
  savedRadioNameIssue,
  savedRadioStationSelectItems,
  savedRadioStationSelectValue,
  txPowerWattsFieldError,
  txPowerWattsFromText,
  type SavedRadio,
  type SavedRadioDraft,
} from '~/utils/saved-radios';
import { radioMemoryPortHint } from '~/utils/radio-dialog-message';

const props = defineProps<{
  open: boolean;
  radio?: SavedRadio;
  /** Create-only starting point, used by onboarding and Save radio. */
  initialManufacturer?: string;
  initialModel?: string;
  initialName?: string;
  initialBaudRate?: number;
  initialSerialPort?: string;
  /** When true, manufacturer and model cannot be changed (Save radio on a guest card). */
  lockModel?: boolean;
}>();

const emit = defineEmits<{
  'update:open': [open: boolean];
  save: [draft: SavedRadioDraft, stationAntennaIds: string[]];
}>();

const { configurations, manufacturers } = useRadio();
const { radios } = useSavedRadios();
const { stations, antennas, store: stationAntennaStore } = useStationAntennas();

const name = shallowRef('');
const manufacturer = shallowRef<string | undefined>();
const model = shallowRef<string | undefined>();
const baudRate = shallowRef<number | undefined>();
const serialPort = shallowRef<string | undefined>();
const aprsBaudRate = shallowRef<number | undefined>();
const aprsSerialPort = shallowRef<string | undefined>();
const txPower = shallowRef('');
const stationId = shallowRef(NO_STATION_VALUE);
const stationAntennaIds = ref<string[]>([]);
const ports = ref<Array<{ label: string; value: string }>>([]);
const portHardwareByPath = ref<Record<string, SerialPortHardware>>({});
const loadingPorts = shallowRef(false);
const nameError = shallowRef<string | undefined>();
const manufacturerError = shallowRef<string | undefined>();
const modelError = shallowRef<string | undefined>();
const baudError = shallowRef<string | undefined>();
const portError = shallowRef<string | undefined>();
const aprsBaudError = shallowRef<string | undefined>();
const aprsPortError = shallowRef<string | undefined>();
const txPowerError = shallowRef<string | undefined>();

const liveNameIssue = computed(() =>
  savedRadioNameIssue(name.value, { radios: radios.value, ignoreId: props.radio?.id }),
);
const nameFieldError = computed(() => nameError.value ?? (name.value.trim() ? liveNameIssue.value : undefined));
const canSave = computed(() => liveNameIssue.value === undefined);

watch(name, () => {
  nameError.value = undefined;
});

const isCreate = computed(() => props.radio === undefined);
const title = computed(() => (isCreate.value ? 'Add radio' : 'Edit radio'));
const description = computed(() =>
  isCreate.value
    ? 'Name this radio, then choose its driver, speed, serial port, and usual transmit power.'
    : props.radio?.name || 'Radio',
);

const modelItems = computed(() => {
  if (!manufacturer.value) {
    return [];
  }

  return configurations.value
    .filter((config) => config.id.manufacturer === manufacturer.value)
    .map((config) => ({
      label: config.id.name,
      value: String(config.id.model),
    }));
});

const selectedConfig = computed(() => {
  if (!model.value) {
    return undefined;
  }

  return configurations.value.find((config) => String(config.id.model) === model.value);
});

const memorySerialPortDescription = computed(() => radioMemoryPortHint(selectedConfig.value));

const aprsProfile = computed(() =>
  aprsReceiveProfile({
    config: selectedConfig.value,
    model: model.value,
    name: selectedConfig.value?.id.name ?? props.radio?.name,
  }),
);

const aprsBaudItems = computed(() => (aprsProfile.value?.baudRates ?? []).map((rate) => ({ label: `${rate} baud`, value: rate })));

const aprsPortFieldDescription = computed(() => {
  if (isKissOnlyAprsProfile(aprsProfile.value)) {
    return 'KISS-only radios use the memory/CAT USB port. Leave this empty to use that default, or pick another adapter. A saved port that is unplugged stays in the list.';
  }

  return 'USB adapter on the control-head COM cable. The same adapter can be saved here and for memory. A saved port that is unplugged stays in the list.';
});

const aprsPortPlaceholder = computed(() => {
  if (aprsSerialPort.value?.trim()) {
    return 'No APRS port';
  }

  const catDefault = serialPort.value?.trim();

  if (isKissOnlyAprsProfile(aprsProfile.value) && catDefault) {
    return `${serialPortLabel(catDefault, readSerialPortSettings().portAliases)} (memory/CAT default)`;
  }

  return 'No APRS port';
});

const showBaudRate = computed(() => {
  if (!selectedConfig.value) {
    return false;
  }

  return shouldSelectProgrammingBaudRate(selectedConfig.value.serialConfig);
});

const baudItems = computed(() => {
  if (!selectedConfig.value) {
    return [];
  }

  return programmingBaudRateSelectItems(selectedConfig.value.serialConfig);
});

function portItemsFor(current: string | undefined, missingSuffix: string): Array<{ label: string; value: string }> {
  const items = ports.value.slice();

  if (current && !items.some((port) => port.value === current)) {
    items.unshift(
      serialPortOption(current, readSerialPortSettings().portAliases, {
        suffix: missingSuffix,
        hardware: portHardwareByPath.value[current],
      }),
    );
  }

  return items;
}

const portItems = computed(() => portItemsFor(serialPort.value, ' (saved)'));

const aprsFieldsReady = ref(false);

const knownStationIds = computed(() => stations.value.map((station) => station.id));

const stationItems = computed(() =>
  savedRadioStationSelectItems(
    stations.value.map((station) => ({
      id: station.id,
      nickname: station.nickname,
      description: formatStationLocation(station),
    })),
  ),
);

function stationIdForSave(): string | undefined {
  return resolveSavedRadioStationDraft(stationId.value, knownStationIds.value);
}

const linkedStationId = computed(() => stationIdForSave());

const stationAntennaItems = computed(() => {
  const linked = linkedStationId.value;

  if (!linked) {
    return [];
  }

  return antennas.value
    .filter((antenna) => antennaIsAtStation(antenna, linked))
    .map((antenna) => ({
      label: antenna.nickname,
      id: antenna.id,
    }));
});

watch(stationId, () => {
  const linked = stationIdForSave();

  if (!linked) {
    stationAntennaIds.value = [];
    return;
  }

  const valid = new Set(
    antennas.value
      .filter((antenna) => antennaIsAtStation(antenna, linked))
      .map((antenna) => antenna.id),
  );
  stationAntennaIds.value = stationAntennaIds.value.filter((id) => valid.has(id));
});

const aprsPortItems = computed(() =>
  aprsSerialPortMenuItems(
    ports.value,
    aprsSerialPort.value,
    aprsSerialPort.value
      ? serialPortOption(aprsSerialPort.value, readSerialPortSettings().portAliases, { suffix: ' (saved, not connected)' })
      : undefined,
  ),
);

function onManufacturer(value: string | undefined): void {
  if (value !== manufacturer.value) {
    model.value = undefined;
  }

  manufacturer.value = value;
}

watch(selectedConfig, (config) => {
  if (!config) {
    baudRate.value = undefined;
    return;
  }

  const listed = listedProgrammingBaudRates(config.serialConfig);

  if (!shouldSelectProgrammingBaudRate(config.serialConfig)) {
    baudRate.value = undefined;
    return;
  }

  if (baudRate.value === undefined || !listed.includes(baudRate.value)) {
    baudRate.value = defaultProgrammingBaudRate(config.serialConfig);
  }
});

watch(
  () => props.open,
  (open) => {
    if (!open) {
      return;
    }

    const draft = props.radio ? draftFromSavedRadio(props.radio) : undefined;
    name.value = draft?.name ?? (props.radio ? '' : props.initialName ?? '');
    manufacturer.value = draft?.manufacturer ?? (props.radio ? undefined : props.initialManufacturer);
    model.value = draft?.model ?? (props.radio ? undefined : props.initialModel);
    baudRate.value = draft?.baudRate ?? (props.radio ? undefined : props.initialBaudRate);
    serialPort.value = draft?.serialPort ?? (props.radio ? undefined : props.initialSerialPort);
    aprsBaudRate.value = draft?.aprsBaudRate;
    aprsSerialPort.value = draft?.aprsSerialPort;
    aprsFieldsReady.value = false;
    txPower.value = draft?.txPowerWatts !== undefined ? String(draft.txPowerWatts) : '';
    stationId.value = props.radio
      ? savedRadioStationSelectValue(draft?.stationId, knownStationIds.value)
      : defaultNewSavedRadioStationId(knownStationIds.value);
    stationAntennaIds.value = props.radio
      ? stationAntennaIdsUsedByRadio(stationAntennaStore.value, props.radio.id)
      : [];
    nameError.value = undefined;
    manufacturerError.value = undefined;
    modelError.value = undefined;
    baudError.value = undefined;
    portError.value = undefined;
    aprsBaudError.value = undefined;
    aprsPortError.value = undefined;
    txPowerError.value = undefined;
    void loadPorts();
    void nextTick(() => {
      aprsFieldsReady.value = true;
    });
  },
);

async function applyFinderPortToMemory(path: string): Promise<void> {
  await loadPorts();
  serialPort.value = path;
  portError.value = undefined;
}

async function applyFinderPortToAprs(path: string): Promise<void> {
  await loadPorts();
  aprsSerialPort.value = path;
  aprsPortError.value = undefined;
}

async function loadPorts(): Promise<void> {
  loadingPorts.value = true;

  try {
    const { paths, info } = await listSerialPorts();
    portHardwareByPath.value = info;
    ports.value = serialPortSelectItems(paths, {
      ...readSerialPortSettings(),
      hardwareByPath: info,
    });
  } catch (cause) {
    console.error('Failed to list serial ports', cause);
    ports.value = [];
  } finally {
    loadingPorts.value = false;
  }
}

watch(aprsProfile, (profile) => {
  if (!profile) {
    return;
  }

  const rate = aprsBaudRate.value;

  if (rate === undefined || !profile.baudRates.some((entry) => entry === rate)) {
    aprsBaudRate.value = profile.baudRate;
  }
});

function aprsDraftIssues() {
  return savedRadioDraftIssues(
    {
      name: name.value,
      manufacturer: manufacturer.value ?? '',
      model: model.value ?? '',
      baudRate: showBaudRate.value ? baudRate.value : undefined,
      serialPort: serialPort.value ?? '',
      txPowerWatts: txPowerWattsFromText(txPower.value),
      aprsSerialPort: aprsSerialPort.value,
      aprsBaudRate: aprsBaudRate.value,
      stationId: stationIdForSave(),
    },
    {
      radios: radios.value,
      ignoreId: props.radio?.id,
      aprsBaudRates: aprsProfile.value?.baudRates,
    },
  );
}

function onAprsFieldBlur(): void {
  if (!aprsFieldsReady.value || !aprsProfile.value) {
    return;
  }

  const issues = aprsDraftIssues();
  aprsBaudError.value = issues.aprsBaudRate;
  aprsPortError.value = issues.aprsSerialPort;
}

function clearAprsPort(): void {
  aprsSerialPort.value = undefined;
  aprsPortError.value = undefined;
}

function close(): void {
  emit('update:open', false);
}

function save(): void {
  const txPowerWatts = txPowerWattsFromText(txPower.value);
  const profile = aprsProfile.value;
  const draft: SavedRadioDraft = {
    name: name.value,
    manufacturer: manufacturer.value ?? '',
    model: model.value ?? '',
    baudRate: showBaudRate.value ? baudRate.value : undefined,
    serialPort: serialPort.value ?? '',
    txPowerWatts,
    aprsSerialPort: profile ? (aprsSerialPort.value ?? '') : props.radio?.aprsSerialPort,
    aprsBaudRate: profile ? aprsBaudRate.value : props.radio?.aprsBaudRate,
    stationId: stationIdForSave(),
  };
  const listed = selectedConfig.value ? listedProgrammingBaudRates(selectedConfig.value.serialConfig) : [];
  const issues = savedRadioDraftIssues(draft, {
    radios: radios.value,
    ignoreId: props.radio?.id,
    baudRates: listed,
    aprsBaudRates: profile?.baudRates,
  });

  nameError.value = issues.name;
  manufacturerError.value = issues.manufacturer;
  modelError.value = issues.model;
  baudError.value = issues.baudRate;
  portError.value = issues.serialPort;
  aprsBaudError.value = issues.aprsBaudRate;
  aprsPortError.value = issues.aprsSerialPort;
  txPowerError.value = txPowerWattsFieldError(txPower.value);

  if (savedRadioDraftHasIssues(issues) || txPowerError.value) {
    return;
  }

  emit('save', draft, [...stationAntennaIds.value]);
}
</script>

<template>
  <UModal
    :open="open"
    :title="title"
    :description="description"
    class="max-w-lg"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <UFormField label="Name" :error="nameFieldError" required>
          <UInput v-model="name" class="w-full" placeholder="Mobile" />
        </UFormField>

        <UFormField label="Manufacturer" :error="manufacturerError" required>
          <USelectMenu
            :model-value="manufacturer"
            :items="manufacturers"
            :disabled="lockModel"
            placeholder="Select manufacturer"
            class="w-full"
            @update:model-value="onManufacturer"
          />
        </UFormField>

        <UFormField label="Model" :error="modelError" required>
          <USelectMenu
            v-model="model"
            :items="modelItems"
            value-key="value"
            :disabled="!manufacturer || lockModel"
            placeholder="Select model"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="showBaudRate"
          label="Baud rate"
          description="Match the radio's PC port speed"
          :error="baudError"
          required
        >
          <USelect
            v-model="baudRate"
            :items="baudItems"
            value-key="value"
            placeholder="Select baud rate"
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="Memory serial port"
          :description="memorySerialPortDescription"
          :error="portError"
          required
        >
          <div class="flex gap-2">
            <USelectMenu
              v-model="serialPort"
              :items="portItems"
              value-key="value"
              placeholder="Select a serial port"
              class="w-full"
              :loading="loadingPorts"
            />
            <UTooltip text="Refresh serial ports">
              <UButton
                icon="i-lucide-refresh-cw"
                color="neutral"
                variant="outline"
                :disabled="loadingPorts"
                aria-label="Refresh serial ports"
                @click="loadPorts"
              />
            </UTooltip>
            <SerialPortFinderOpenButton
              mode="picker"
              :disabled="loadingPorts"
              @port-selected="applyFinderPortToMemory"
            />
          </div>
          <SerialPortProlificHint :path="serialPort" :hardware-by-path="portHardwareByPath" />
        </UFormField>

        <template v-if="aprsProfile">
          <UFormField label="APRS baud" :description="aprsProfile.help" :error="aprsBaudError" required>
            <USelect
              v-model="aprsBaudRate"
              :items="aprsBaudItems"
              value-key="value"
              placeholder="Select APRS baud"
              class="w-full"
              @blur="onAprsFieldBlur"
            />
          </UFormField>

          <UFormField
            label="APRS serial port"
            :description="aprsPortFieldDescription"
            :error="aprsPortError"
          >
            <div class="flex gap-2">
              <USelectMenu
                v-model="aprsSerialPort"
                :items="aprsPortItems"
                value-key="value"
                :placeholder="aprsPortPlaceholder"
                class="w-full"
                :loading="loadingPorts"
                @blur="onAprsFieldBlur"
                @update:model-value="aprsPortError = undefined"
              />
              <UTooltip text="Clear APRS serial port">
                <UButton
                  icon="i-lucide-x"
                  color="neutral"
                  variant="outline"
                  :disabled="!aprsSerialPort"
                  aria-label="Clear APRS serial port"
                  @click="clearAprsPort"
                />
              </UTooltip>
              <UTooltip text="Refresh serial ports">
                <UButton
                  icon="i-lucide-refresh-cw"
                  color="neutral"
                  variant="outline"
                  :disabled="loadingPorts"
                  aria-label="Refresh APRS serial ports"
                  @click="loadPorts"
                />
              </UTooltip>
              <SerialPortFinderOpenButton
                mode="picker"
                :disabled="loadingPorts"
                @port-selected="applyFinderPortToAprs"
              />
            </div>
          </UFormField>
        </template>

        <UFormField
          label="Station"
          description="Site where you usually operate this radio. New radios start at Home."
        >
          <USelect
            v-model="stationId"
            :items="stationItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="linkedStationId"
          label="Station antennas"
          description="Antennas at this site that this radio uses."
        >
          <USelectMenu
            v-model="stationAntennaIds"
            :items="stationAntennaItems"
            value-key="id"
            multiple
            class="w-full"
            :search-input="false"
            placeholder="Choose antennas"
          />
        </UFormField>

        <UFormField
          label="TX power (W)"
          description="Fills the station log when this radio is selected."
          :error="txPowerError"
        >
          <UInput v-model="txPower" inputmode="decimal" class="w-full tabular-nums" placeholder="5" />
        </UFormField>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton color="primary" :label="isCreate ? 'Add' : 'Save'" :disabled="!canSave" @click="save" />
      </div>
    </template>
  </UModal>
</template>
