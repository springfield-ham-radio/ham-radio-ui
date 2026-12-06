<template>
  <AppPage
    page="log"
    body="fill"
    class="h-full min-h-0"
    :subtitle="logPageSubtitle"
    :help="LOG_PAGE_HELP"
    :scrolled="scrolled"
  >
    <template #secondary="{ compact }">
      <UTooltip text="Export ADIF">
        <UButton
          icon="i-lucide-file-down"
          color="neutral"
          variant="outline"
          size="md"
          aria-label="Export station log to ADIF"
          :loading="isExporting"
          @click="onExportAdif"
        />
      </UTooltip>
      <UTooltip text="Import ADIF">
        <UButton
          icon="i-lucide-file-up"
          color="neutral"
          variant="outline"
          size="md"
          aria-label="Import station log from ADIF"
          :loading="isImporting"
          @click="onImportAdif"
        />
      </UTooltip>
      <UButton
        icon="i-lucide-map"
        color="neutral"
        :variant="showMap ? 'soft' : 'outline'"
        size="md"
        :label="compact ? undefined : 'Map'"
        aria-label="Map"
        :aria-pressed="showMap"
        @click="showMap = !showMap"
      />
    </template>
    <template #primary="{ compact }">
      <UButton
        icon="i-lucide-plus"
        color="primary"
        size="md"
        :label="compact ? undefined : 'Add contact'"
        aria-label="Add contact"
        @click="openCreate"
      />
    </template>

    <div class="flex h-full min-h-0">
      <StationLogSummary :summary="summary" :scoped-to-search="search.trim().length > 0" />
      <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3 px-4 py-3">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Search by callsign, name, band, radio, antenna, notes, or park"
          size="sm"
          class="w-full max-w-sm"
        />

        <UAlert
          v-if="error"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not load station log"
          :description="error"
        />

        <USplitter
          :key="showMap ? 'map' : 'table'"
          orientation="vertical"
          :items="splitterItems"
          :auto-save-id="showMap ? 'ham-radio-station-log' : undefined"
          class="min-h-0 w-full flex-1"
          :ui="{ handle: 'h-3' }"
        >
          <template #map>
            <StationLogMap
              ref="stationLogMapRef"
              class="h-full min-h-0"
              :qsos="filteredQsos"
              :stations="stations"
              :selected-qso-ids="[...selectedQsoIds]"
              @pick="onMapPick"
            />
          </template>
          <template #contacts>
            <div
              ref="contactsScroll"
              class="h-full min-h-0 w-full overflow-auto"
              @scroll.passive="onScroll"
            >
              <UTable
                v-model:sorting="sorting"
                :data="displayQsos"
                :columns="columns"
                :meta="tableMeta"
                :get-row-id="(row) => row.id"
                :sorting-options="{ enableSortingRemoval: false }"
                :loading="isLoading"
                sticky
                class="max-h-full"
                :ui="{
                  thead: 'bg-default',
                  th: 'h-8 px-2 py-0 text-sm font-medium bg-default',
                  td: 'h-8 px-2 py-0 text-xs tabular-nums align-middle',
                  empty: 'py-8 text-center text-sm text-muted',
                  tr: 'cursor-pointer',
                }"
                empty="No contacts yet. Add one here, or import an ADIF file."
                @select="onSelectContact"
              >
                <template #startedAt-header="{ column }">
                  <button
                    type="button"
                    class="inline-flex items-center gap-0.5 font-medium"
                    @click="column.toggleSorting()"
                  >
                    Local Time
                    <UIcon
                      :name="column.getIsSorted() === 'asc' ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                      class="size-3.5 text-muted"
                    />
                  </button>
                </template>
                <template #theirCallsign-cell="{ row }">
                  <span :data-qso-row-id="row.original.id">{{ row.original.theirCallsign }}</span>
                </template>
                <template #qrzStatus-cell="{ row }">
                  <UIcon
                    v-if="row.original.qrzStatus === 'Y'"
                    name="i-lucide-check"
                    class="size-3.5 text-success"
                    aria-label="Uploaded to QRZ"
                  />
                  <span v-else-if="row.original.qrzStatus === 'M'" title="Modified since QRZ upload">M</span>
                  <span v-else>—</span>
                </template>
                <template #notesLabel-cell="{ row }">
                  <span class="block max-w-48 truncate" :title="row.original.comment">
                    {{ row.original.notesLabel }}
                  </span>
                </template>
                <template #actions-cell="{ row }">
                  <div class="flex items-center justify-end gap-0.5" @click.stop>
                    <UButton
                      icon="i-lucide-pencil"
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      :aria-label="`Edit ${row.original.theirCallsign}`"
                      @click="openEdit(row.original)"
                    />
                    <UButton
                      icon="i-lucide-trash-2"
                      color="error"
                      variant="ghost"
                      size="xs"
                      aria-label="Delete contact"
                      @click="removeQso(row.original.id)"
                    />
                  </div>
                </template>
              </UTable>
            </div>
          </template>
          <template #resize-handle>
            <div
              class="pointer-events-none absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-accented group-hover:bg-primary group-data-[state=drag]:bg-primary"
            />
            <span class="sr-only">Resize map</span>
          </template>
        </USplitter>

        <StationLogEditor v-model:open="editorOpen" :qso="editingQso" :defaults="logDefaults" @save="onSave" />
      </div>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import type { SplitterItem, TableColumn, TableRow } from '@nuxt/ui';
import { contactAntennaLabel } from '~/utils/antenna-station';
import { myCoordinatesFromSavedStation } from '~/utils/station-log-qso-location';
import { formatFrequencyMHz } from '~/utils/channel-edit';
import type { StationLogQso, StationLogQsoInput } from '~/utils/station-log-db';
import { locationKeyForQso, qslTableLabel } from '~/utils/station-log-map';
import {
  formatStationLogLocalTime,
  stationLogBandLabel,
  stationLogPotaRef,
  stationLogQrzStatus,
  summarizeStationLog,
} from '~/utils/station-log-summary';
import { LOG_PAGE_HELP, logPageStatusLine } from '~/utils/log-page-status';

useHead({ title: 'Log' });

const {
  qsos,
  filteredQsos,
  isLoading,
  error,
  search,
  refresh,
  createQso,
  updateQso,
  removeQso,
  exportAdif,
  importAdif,
} = useStationLog();

const { antennas, stations, selected: selectedAntenna, selectedStation } = useStationAntennas();
const { radios } = useSavedRadios();

const isExporting = ref(false);
const isImporting = ref(false);
const showMap = ref(true);

const contactsScroll = useTemplateRef<HTMLElement>('contactsScroll');
const { scrolled, onScroll } = useScrolledShadow(contactsScroll);

const logPageSubtitle = computed(() =>
  logPageStatusLine({
    totalCount: qsos.value.length,
    visibleCount: filteredQsos.value.length,
    searchActive: search.value.trim().length > 0,
    loading: isLoading.value,
    error: error.value ?? undefined,
  }),
);

const mapPanes: SplitterItem[] = [
  { id: 'map', slot: 'map', defaultSize: 42, minSize: 18, maxSize: 85, class: 'h-full min-h-0 w-full flex-col overflow-hidden' },
  { id: 'contacts', slot: 'contacts', defaultSize: 58, minSize: 15, class: 'h-full min-h-0 w-full flex-col' },
];

const tablePanes: SplitterItem[] = [
  { id: 'contacts', slot: 'contacts', defaultSize: 100, class: 'h-full min-h-0 w-full flex-col' },
];

const splitterItems = computed(() => (showMap.value ? mapPanes : tablePanes));

const editorOpen = ref(false);
const editingQso = ref<StationLogQso | undefined>();
const sorting = ref([{ id: 'startedAt', desc: true }]);
const selectedQsoIds = ref<Set<string>>(new Set());
const stationLogMapRef = useTemplateRef('stationLogMapRef');

const tableMeta = computed(() => {
  void selectedQsoIds.value;

  return {
    class: {
      tr: (row: TableRow<DisplayQso>) =>
        selectedQsoIds.value.has(row.original.id) ? 'bg-primary/15 dark:bg-primary/25' : '',
    },
  };
});

interface DisplayQso extends StationLogQso {
  startedLabel: string;
  bandLabel: string;
  modeLabel: string;
  frequencyLabel: string;
  rstLabel: string;
  nameLabel: string;
  potaLabel: string;
  qrzStatus?: 'Y' | 'M';
  notesLabel: string;
  radioLabel: string;
  antennaLabel: string;
}

const summary = computed(() => summarizeStationLog(filteredQsos.value));

const displayQsos = computed<DisplayQso[]>(() => {
  return filteredQsos.value.map((qso) => ({
    ...qso,
    startedLabel: formatStationLogLocalTime(qso.startedAt),
    bandLabel: stationLogBandLabel(qso),
    modeLabel: qso.submode ? `${qso.mode}/${qso.submode}` : qso.mode,
    frequencyLabel: qso.frequencyHz !== undefined ? formatFrequencyMHz(qso.frequencyHz) : '—',
    rstLabel: [qso.rstSent, qso.rstReceived].filter(Boolean).join(' / ') || '—',
    nameLabel: qso.theirName || '—',
    potaLabel: stationLogPotaRef(qso) || '—',
    qrzStatus: stationLogQrzStatus(qso),
    notesLabel: qso.comment || '—',
    radioLabel: qso.myRig || '—',
    antennaLabel: qso.myAntenna || '—',
  }));
});

const logDefaults = computed<Partial<StationLogQsoInput>>(() => {
  const radio = radios.value.length === 1 ? radios.value[0] : undefined;
  const myStation = myCoordinatesFromSavedStation(selectedStation.value);

  return {
    myRig: radio?.name,
    myAntenna: contactAntennaLabel({
      antennas: antennas.value,
      stations: stations.value,
      radio,
      selectedStationAntenna: selectedAntenna.value,
    }),
    myLatitude: myStation.myLatitude,
    myLongitude: myStation.myLongitude,
  };
});

const columns: TableColumn<DisplayQso>[] = [
  {
    accessorKey: 'startedAt',
    header: 'Local Time',
    cell: ({ row }) => row.original.startedLabel,
  },
  {
    accessorKey: 'theirCallsign',
    header: 'Call',
    enableSorting: false,
  },
  {
    accessorKey: 'bandLabel',
    header: 'Band',
    enableSorting: false,
  },
  {
    accessorKey: 'modeLabel',
    header: 'Mode',
    enableSorting: false,
  },
  {
    accessorKey: 'frequencyLabel',
    header: 'Freq',
    enableSorting: false,
  },
  {
    accessorKey: 'rstLabel',
    header: 'RST',
    enableSorting: false,
  },
  {
    accessorKey: 'nameLabel',
    header: 'Name',
    enableSorting: false,
  },
  {
    accessorKey: 'potaLabel',
    header: 'POTA',
    enableSorting: false,
  },
  {
    accessorKey: 'qrzStatus',
    header: 'QRZ',
    enableSorting: false,
  },
  {
    accessorKey: 'notesLabel',
    header: 'Notes',
    enableSorting: false,
  },
  {
    accessorKey: 'radioLabel',
    header: 'Radio',
    enableSorting: false,
  },
  {
    accessorKey: 'antennaLabel',
    header: 'Antenna',
    enableSorting: false,
  },
  {
    id: 'qsl',
    header: 'Card',
    enableSorting: false,
    cell: ({ row }) => qslTableLabel(row.original),
  },
  {
    id: 'actions',
    header: '',
    enableSorting: false,
  },
];

function selectionMatches(ids: readonly string[]): boolean {
  if (ids.length !== selectedQsoIds.value.size) {
    return false;
  }

  return ids.every((id) => selectedQsoIds.value.has(id));
}

function clearContactSelection(): void {
  selectedQsoIds.value = new Set();
}

function scrollSelectedContactsIntoView(): void {
  nextTick(() => {
    for (const id of selectedQsoIds.value) {
      const row = document.querySelector(`[data-qso-row-id="${CSS.escape(id)}"]`);
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });
}

function applyContactSelection(ids: readonly string[]): void {
  selectedQsoIds.value = new Set(ids);

  if (ids.length === 0) {
    return;
  }

  scrollSelectedContactsIntoView();

  if (!showMap.value) {
    return;
  }

  const first = filteredQsos.value.find((qso) => qso.id === ids[0]);
  const locationKey = first ? locationKeyForQso(first) : undefined;

  if (locationKey) {
    void stationLogMapRef.value?.revealLocationKey(locationKey);
  }
}

function toggleContactSelection(ids: readonly string[]): void {
  if (ids.length > 0 && selectionMatches(ids)) {
    clearContactSelection();
    return;
  }

  applyContactSelection(ids);
}

function onSelectContact(event: Event, row: TableRow<DisplayQso>): void {
  const target = event.target;

  if (target instanceof Element && target.closest('button, a, input, [role="checkbox"]')) {
    return;
  }

  toggleContactSelection([row.original.id]);
}

function onMapPick(payload: { qsoIds: string[] }): void {
  toggleContactSelection(payload.qsoIds);
}

function onLogKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    clearContactSelection();
  }
}

function openCreate(): void {
  editingQso.value = undefined;
  editorOpen.value = true;
}

function openEdit(qso: StationLogQso): void {
  editingQso.value = qso;
  editorOpen.value = true;
}

async function onSave(payload: StationLogQsoInput & { id?: string }): Promise<void> {
  try {
    if (payload.id) {
      await updateQso({
        id: payload.id,
        startedAt: payload.startedAt,
        endedAt: payload.endedAt,
        theirCallsign: payload.theirCallsign,
        frequencyHz: payload.frequencyHz,
        band: payload.band,
        mode: payload.mode,
        submode: payload.submode,
        rstSent: payload.rstSent,
        rstReceived: payload.rstReceived,
        theirName: payload.theirName,
        theirQth: payload.theirQth,
        theirGridsquare: payload.theirGridsquare,
        latitude: payload.latitude,
        longitude: payload.longitude,
        txPowerWatts: payload.txPowerWatts,
        comment: payload.comment,
        operatorCallsign: payload.operatorCallsign,
        stationCallsign: payload.stationCallsign,
        myGridsquare: payload.myGridsquare,
        myLatitude: payload.myLatitude,
        myLongitude: payload.myLongitude,
        myRig: payload.myRig,
        myAntenna: payload.myAntenna,
        qslSent: payload.qslSent === true,
        qslReceived: payload.qslReceived === true,
        adifExtra: payload.adifExtra,
        createdAt: payload.createdAt ?? editingQso.value?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
      });
    } else {
      await createQso(payload);
    }

    editorOpen.value = false;
  } catch {
    // Toast is shown by the composable.
  }
}

async function onExportAdif(): Promise<void> {
  isExporting.value = true;

  try {
    await exportAdif();
  } catch {
    // Toast is shown by the composable.
  } finally {
    isExporting.value = false;
  }
}

async function onImportAdif(): Promise<void> {
  isImporting.value = true;

  try {
    await importAdif();
  } catch {
    // Toast is shown by the composable.
  } finally {
    isImporting.value = false;
  }
}

onMounted(() => {
  void refresh();
  window.addEventListener('keydown', onLogKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onLogKeydown);
});
</script>
