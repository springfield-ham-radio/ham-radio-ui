<script setup lang="ts">
import {
  antennaIsAtStation,
  formatAntennaBands,
  formatAntennaGeometry,
  formatAntennaProduct,
  preferencesStationsPath,
  radioStationAntennaDisplayRows,
  type StationAntenna,
} from '~/utils/antenna-station';
import { sweepCountForAntennas, swrSweepDeletePhrase } from '~/utils/antenna-swr';

const props = defineProps<{
  stationId?: string;
  radioId?: string;
}>();

const { antennas, addAntenna, saveAntenna, removeAntenna, store: stationAntennaStore } = useStationAntennas();
const { radios } = useSavedRadios();
const { store: swrStore } = useAntennaSwr();

function usedByRadiosLabel(antenna: StationAntenna): string | undefined {
  const ids = antenna.usedByRadioIds;

  if (!ids?.length) {
    return undefined;
  }

  const names = ids
    .map((id) => radios.value.find((radio) => radio.id === id)?.name)
    .filter((name): name is string => Boolean(name));

  if (names.length === 0) {
    return undefined;
  }

  return `Used by ${names.join(', ')}`;
}

const editorOpen = ref(false);
const editing = ref<StationAntenna | undefined>();
const removeConfirmOpen = ref(false);
const pendingRemove = ref<StationAntenna | undefined>();
const swrOpen = ref(false);
const swrAntennaId = ref<string | undefined>();
const swrAntennaLabel = ref<string | undefined>();

const removeConfirmMessage = computed(() => {
  const antenna = pendingRemove.value;

  if (!antenna) {
    return '';
  }

  const place = props.radioId ? 'radio' : 'station';
  return `Remove ${antenna.nickname} from this ${place}${swrSweepDeletePhrase(sweepCountForAntennas(swrStore.value, [antenna.id]))}?`;
});

const mountedAntennas = computed(() =>
  props.radioId
    ? antennas.value.filter((antenna) => antenna.radioId === props.radioId)
    : antennas.value.filter((antenna) => antennaIsAtStation(antenna, props.stationId)),
);

const stationAntennaRows = computed(() =>
  props.radioId ? radioStationAntennaDisplayRows(stationAntennaStore.value, props.radioId) : [],
);

const hasListedAntennas = computed(
  () => stationAntennaRows.value.length > 0 || mountedAntennas.value.length > 0,
);

function openCreate(): void {
  editing.value = undefined;
  editorOpen.value = true;
}

function openEdit(antenna: StationAntenna): void {
  editing.value = antenna;
  editorOpen.value = true;
}

function onSave(draft: Parameters<typeof addAntenna>[0]): void {
  if (editing.value) {
    saveAntenna(editing.value.id, { ...draft, stationId: draft.stationId ?? props.stationId });
  } else {
    addAntenna({ ...draft, stationId: draft.stationId ?? props.stationId });
  }

  editorOpen.value = false;
  editing.value = undefined;
}

function requestRemove(antenna: StationAntenna): void {
  pendingRemove.value = antenna;
  removeConfirmOpen.value = true;
}

function cancelRemove(): void {
  removeConfirmOpen.value = false;
  pendingRemove.value = undefined;
}

function openSwrLog(antenna: StationAntenna): void {
  swrAntennaId.value = antenna.id;
  swrAntennaLabel.value = antenna.nickname;
  swrOpen.value = true;
}

function confirmRemove(): void {
  const antenna = pendingRemove.value;

  if (antenna) {
    removeAntenna(antenna.id);
  }

  cancelRemove();
}
</script>

<template>
  <div class="ml-12 flex flex-col gap-2">
    <ul v-if="hasListedAntennas" class="divide-y divide-default overflow-hidden rounded-lg bg-default ring-1 ring-default">
      <li
        v-for="row in stationAntennaRows"
        :key="`station-${row.antennaId}`"
        class="flex items-center gap-3 px-3 py-2"
      >
        <div class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted ring-1 ring-default">
          <UIcon name="i-lucide-antenna" class="size-3.5 text-highlighted" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium text-highlighted">{{ row.antennaNickname }}</p>
          <p class="truncate text-xs text-muted">Station: {{ row.stationNickname }}</p>
          <NuxtLink
            :to="preferencesStationsPath(row.stationId)"
            class="text-xs text-primary underline"
          >
            Manage in Stations
          </NuxtLink>
        </div>
      </li>
      <li
        v-for="antenna in mountedAntennas"
        :key="antenna.id"
        class="flex items-center gap-3 px-3 py-2"
      >
        <div class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted ring-1 ring-default">
          <UIcon name="i-lucide-antenna" class="size-3.5 text-highlighted" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium text-highlighted">{{ antenna.nickname }}</p>
          <p v-if="formatAntennaProduct(antenna)" class="truncate text-xs text-muted">{{ formatAntennaProduct(antenna) }}</p>
          <p class="truncate text-xs text-muted">{{ formatAntennaGeometry(antenna) }}</p>
          <p class="truncate text-xs text-muted">{{ formatAntennaBands(antenna.bands, antenna.trapped === true) }}</p>
          <p v-if="usedByRadiosLabel(antenna)" class="truncate text-xs text-muted">{{ usedByRadiosLabel(antenna) }}</p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            label="SWR"
            @click="openSwrLog(antenna)"
          />
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-pencil"
            size="xs"
            aria-label="Edit antenna"
            @click="openEdit(antenna)"
          />
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-trash-2"
            size="xs"
            aria-label="Remove antenna"
            @click="requestRemove(antenna)"
          />
        </div>
      </li>
    </ul>
    <p v-else class="text-xs text-muted">
      {{ radioId ? 'No antennas on this radio yet.' : 'No antennas at this site yet.' }}
    </p>
    <div>
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="ghost"
        size="xs"
        label="Add antenna"
        @click="openCreate"
      />
    </div>
  </div>

  <AntennaStationEditor
    v-model:open="editorOpen"
    :antenna="editing"
    :station-id="stationId"
    :radio-id="radioId"
    @save="onSave"
  />

  <SwrLogSlideover
    v-model:open="swrOpen"
    :antenna-id="swrAntennaId"
    :antenna-label="swrAntennaLabel"
  />

  <UModal v-model:open="removeConfirmOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">Remove antenna?</h2>
          <p class="mt-2 text-sm text-muted">{{ removeConfirmMessage }}</p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelRemove" />
          <UButton label="Remove" color="error" @click="confirmRemove" />
        </div>
      </div>
    </template>
  </UModal>
</template>
