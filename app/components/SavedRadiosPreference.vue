<script setup lang="ts">
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import { effectiveAprsSerialPort } from '~/utils/aprs-connection';
import { serialPortLabel } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';
import { formatEquipmentBands, radioBandsFromConfig } from '~/utils/radio-bands';
import { antennasOnRadio, savedRadioAntennaDetailNames } from '~/utils/antenna-station';
import { antennaIdsFromRadioDelete, sweepCountForAntennas } from '~/utils/antenna-swr';
import { savedRadioModelLabel, type SavedRadio, type SavedRadioDraft } from '~/utils/saved-radios';

const { radios, saveRadio, deleteRadio } = useSavedRadios();
const { addSavedRadio } = useAddSavedRadio();
const { removeRadioAntennas, stations, store: stationAntennaStore, syncRadioStationAntennas } = useStationAntennas();
const { store: swrStore, removeSweepsForAntennas } = useAntennaSwr();
const { cardMemoryUnsaved, clearCardSession, configurations } = useRadio();
const { cardById, closeCard } = useRadioBoard();
const { disconnect } = useCat();
const { disconnect: disconnectAprs } = useAprs();

const editorOpen = shallowRef(false);
const editing = shallowRef<SavedRadio | undefined>();
const removeConfirmOpen = shallowRef(false);
const pendingRemove = shallowRef<SavedRadio | undefined>();

function openCreate(): void {
  editing.value = undefined;
  editorOpen.value = true;
}

function openEdit(radio: SavedRadio): void {
  editing.value = radio;
  editorOpen.value = true;
}

function onSave(draft: SavedRadioDraft, stationAntennaIds: string[]): void {
  const current = editing.value;

  if (!current) {
    if (addSavedRadio(draft, stationAntennaIds)) {
      editorOpen.value = false;
    }

    return;
  }

  const saved = saveRadio(current.id, draft);

  if (!saved) {
    return;
  }

  if (saved.model !== current.model) {
    clearCardSession(saved.id);
  }

  syncRadioStationAntennas(saved.id, saved.stationId, stationAntennaIds);
  editorOpen.value = false;
}

const removeConfirmDescription = computed(() => {
  const radio = pendingRemove.value;

  if (!radio) {
    return '';
  }

  let description = `Remove ${radio.name} and the antennas mounted on it? An open card for it will close. The driver stays installed.`;

  if (cardMemoryUnsaved(radio.id)) {
    description += ' That card has unsaved memory edits that will be lost.';
  }

  const antennaIds = antennaIdsFromRadioDelete(antennasOnRadio(stationAntennaStore.value, radio.id), radio.id);
  const sweepCount = sweepCountForAntennas(swrStore.value, antennaIds);

  if (sweepCount > 0) {
    description += ` This also removes ${sweepCount} SWR sweep${sweepCount === 1 ? '' : 's'}.`;
  }

  return description;
});

function requestRemove(radio: SavedRadio): void {
  pendingRemove.value = radio;
  removeConfirmOpen.value = true;
}

function cancelRemove(): void {
  removeConfirmOpen.value = false;
  pendingRemove.value = undefined;
}

async function confirmRemove(): Promise<void> {
  const radio = pendingRemove.value;

  if (radio) {
    const port = cardById(radio.id)?.catPort;

    if (port) {
      await disconnect(port);
    }

    await disconnectAprs(radio.id);

    clearCardSession(radio.id);
    closeCard(radio.id);
    removeSweepsForAntennas(antennaIdsFromRadioDelete(antennasOnRadio(stationAntennaStore.value, radio.id), radio.id));
    removeRadioAntennas(radio.id);
    deleteRadio(radio.id);
  }

  cancelRemove();
}

function radioDetail(radio: SavedRadio): string {
  const parts = [
    savedRadioModelLabel(radio, configurations.value),
    serialPortLabel(radio.serialPort, readSerialPortSettings().portAliases),
  ];

  if (radio.baudRate !== undefined) {
    parts.splice(1, 0, `${radio.baudRate} baud`);
  }

  if (radio.txPowerWatts !== undefined) {
    parts.push(`${radio.txPowerWatts} W`);
  }

  const stationNickname = radio.stationId
    ? stations.value.find((entry) => entry.id === radio.stationId)?.nickname
    : undefined;

  if (stationNickname) {
    parts.push(stationNickname);
  }

  const antennaNames = savedRadioAntennaDetailNames(stationAntennaStore.value, radio.id);

  if (antennaNames.length > 0) {
    parts.push(antennaNames.join(', '));
  }

  const aliases = readSerialPortSettings().portAliases;
  const config = configurations.value.find((entry) => String(entry.id.model) === radio.model);
  const profile = aprsReceiveProfile({ config, model: radio.model, name: radio.name });
  const aprsPort = effectiveAprsSerialPort({
    profile,
    aprsSerialPort: radio.aprsSerialPort,
    catSerialPort: radio.serialPort,
  });

  if (aprsPort.path) {
    const aprsBaud = radio.aprsBaudRate ?? profile?.baudRate;
    const baud = aprsBaud !== undefined ? ` ${aprsBaud}` : '';
    const portLabel = serialPortLabel(aprsPort.path, aliases);
    const suffix = aprsPort.source === 'cat' ? ' (CAT default)' : '';
    parts.push(`APRS ${portLabel}${suffix}${baud}`);
  }

  return parts.join(' · ');
}

function radioBandsLabel(radio: SavedRadio): string | undefined {
  const config = configurations.value.find((entry) => String(entry.id.model) === radio.model);
  const bands = radioBandsFromConfig(config);

  if (bands.length === 0) {
    return undefined;
  }

  return formatEquipmentBands(bands);
}
</script>

<template>
  <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
    <div class="flex flex-col gap-4 px-4 py-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-sm font-medium text-highlighted">Your radios</p>
          <p class="text-xs text-muted">
            Name each radio, then choose its manufacturer, model, memory port, and usual transmit power.
            A radio with APRS receive also stores a separate COM port and baud. Antennas mounted on a radio,
            such as a handheld whip, are listed under that radio. The Radio page opens these as cards.
          </p>
        </div>
        <UButton
          icon="i-lucide-plus"
          color="primary"
          size="xs"
          label="Add radio"
          @click="openCreate"
        />
      </div>

      <ul v-if="radios.length > 0" class="divide-y divide-default rounded-lg bg-muted">
        <li
          v-for="radio in radios"
          :key="radio.id"
          class="flex flex-col gap-2 px-3 py-2.5"
        >
          <div class="flex items-center gap-3">
            <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-default ring-1 ring-default">
              <UIcon name="i-lucide-radio" class="size-4 text-highlighted" />
            </div>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-highlighted">{{ radio.name }}</p>
              <p class="truncate text-xs text-muted">{{ radioDetail(radio) }}</p>
              <p v-if="radioBandsLabel(radio)" class="truncate text-xs text-muted">{{ radioBandsLabel(radio) }}</p>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-lucide-pencil"
                size="xs"
                aria-label="Edit radio"
                @click="openEdit(radio)"
              />
              <UButton
                color="neutral"
                variant="ghost"
                icon="i-lucide-trash-2"
                size="xs"
                aria-label="Remove radio"
                @click="requestRemove(radio)"
              />
            </div>
          </div>
          <AntennaStationPreference :radio-id="radio.id" />
        </li>
      </ul>
      <p v-else class="text-sm text-muted">No radios yet. Add one for each radio you keep plugged in.</p>
    </div>
  </div>

  <SavedRadioEditor v-model:open="editorOpen" :radio="editing" @save="onSave" />

  <UModal
    v-model:open="removeConfirmOpen"
    title="Remove radio?"
    :description="removeConfirmDescription"
    :ui="{ footer: 'justify-end' }"
  >
    <template #footer>
      <UButton color="neutral" variant="outline" label="Cancel" @click="cancelRemove" />
      <UButton color="error" label="Remove" @click="confirmRemove" />
    </template>
  </UModal>
</template>
