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
      <UDropdownMenu :items="adifMenuItems" :content="{ align: 'end' }">
        <UButton
          color="neutral"
          variant="outline"
          size="md"
          :label="compact ? undefined : 'ADIF'"
          trailing-icon="i-lucide-chevron-down"
          aria-label="ADIF import and export"
          :loading="isExporting || isImporting"
        />
      </UDropdownMenu>
      <UButton
        icon="i-lucide-bar-chart-3"
        color="neutral"
        :variant="showStats ? 'soft' : 'outline'"
        size="md"
        :label="compact ? undefined : 'Stats'"
        aria-label="Statistics"
        :aria-pressed="showStats"
        @click="showStats = !showStats"
      />
      <UButton
        icon="i-lucide-map"
        color="neutral"
        :variant="showMap ? 'soft' : 'outline'"
        size="md"
        :class="showMap ? 'v4-log-map-toggle-active' : ''"
        :label="compact ? undefined : 'Map'"
        aria-label="Map"
        :aria-pressed="showMap"
        @click="showMap = !showMap"
      />
    </template>
    <template #primary="{ compact }">
      <span class="inline-flex items-center gap-1.5">
        <UButton
          icon="i-lucide-plus"
          color="primary"
          size="md"
          :label="compact ? undefined : 'Log contact'"
          aria-label="Log contact"
          @click="openCreate"
        />
        <kbd
          v-if="!compact"
          class="pointer-events-none hidden rounded border border-default bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted lg:inline"
          aria-hidden="true"
        >
          N
        </kbd>
      </span>
    </template>

    <div class="flex h-full min-h-0 flex-col">
      <StationLogKpiStrip
        :summary="summary"
        :quick-pills="quickFilterPills"
        :filters="filters"
        @toggle-quick-filter="onToggleQuickFilter"
      />

      <StationLogToolbar
        ref="logToolbarRef"
        v-model:search="search"
        v-model:filters="filters"
        :band-options="bandFilterOptions"
        :mode-options="modeFilterOptions"
        @clear="resetLogFilters"
      >
        <template #trailing>
          <UDropdownMenu :items="columnMenuItems" :content="{ align: 'end' }">
            <UButton
              label="Columns"
              color="neutral"
              variant="outline"
              size="sm"
              trailing-icon="i-lucide-chevron-down"
              aria-label="Choose visible columns"
            />
          </UDropdownMenu>
        </template>
      </StationLogToolbar>

      <UAlert
        v-if="error"
        class="mx-4"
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
            class="h-full min-h-0 px-4 pb-3"
            :qsos="filteredQsos"
            :stations="stations"
            :selected-qso-ids="[...selectedQsoIds]"
            @pick="onMapPick"
          />
        </template>
        <template #contacts>
          <div
            ref="contactsScroll"
            class="h-full min-h-0 w-full overflow-auto px-4 pb-3"
            @scroll.passive="onScroll"
          >
            <UTable
              ref="logTable"
              v-model:row-selection="rowSelection"
              v-model:sorting="sorting"
              v-model:column-visibility="columnVisibility"
              :data="displayQsos"
              :columns="columns"
              :meta="tableMeta"
              :get-row-id="(row) => row.id"
              :sorting-options="{ manualSorting: true, enableSortingRemoval: false }"
              :loading="isLoading"
              sticky
              class="v4-log-library-table max-h-full"
              :ui="{
                empty: 'py-8 text-center text-sm text-muted',
                tr: 'group cursor-pointer',
              }"
              @select="onSelectContact"
            >
              <template #empty>
                <div
                  v-if="!isLoading && displayQsos.length === 0 && qsos.length > 0"
                  class="flex flex-col items-center gap-3 py-8"
                >
                  <p class="text-sm text-muted">No contacts match your active filters</p>
                  <UButton color="primary" variant="soft" label="Clear filters" @click="resetLogFilters" />
                </div>
                <div v-else-if="!isLoading && qsos.length === 0" class="flex flex-col items-center gap-3 py-8">
                  <p class="text-sm text-muted">No contacts yet</p>
                  <div class="flex flex-wrap items-center justify-center gap-2">
                    <UButton icon="i-lucide-plus" color="primary" label="Log contact" @click="openCreate" />
                    <UButton
                      color="neutral"
                      variant="outline"
                      label="Import ADIF"
                      :loading="isImporting"
                      @click="onImportAdif"
                    />
                  </div>
                </div>
              </template>

              <template #startedAt-header="{ column }">
                <StationLogSortableHeader label="Time UTC" :column="column" />
              </template>
              <template #startedAt-cell="{ row }">
                <TimeText :value="row.original.startedAt" class="text-[13px] tabular-nums" />
              </template>

              <template #theirCallsign-header="{ column }">
                <StationLogSortableHeader label="Callsign" :column="column" />
              </template>
              <template #theirCallsign-cell="{ row }">
                <div class="min-w-0" :data-qso-row-id="row.original.id">
                  <span class="block font-mono text-[13px] font-semibold text-highlighted">
                    {{ row.original.theirCallsign }}
                  </span>
                  <span v-if="row.original.theirName" class="block truncate text-[11px] text-muted">
                    {{ row.original.theirName }}
                  </span>
                  <UTooltip
                    v-else-if="lookedUpLogName(row.original)"
                    :text="lookedUpLogTooltip(row.original)"
                    class="block min-w-0"
                  >
                    <span class="flex min-w-0 items-center gap-1 truncate text-[11px] italic text-muted">
                      <span class="truncate">{{ lookedUpLogName(row.original) }}</span>
                      <span class="shrink-0 rounded bg-muted px-1 text-[9px] font-medium not-italic text-toned">Lookup</span>
                    </span>
                  </UTooltip>
                </div>
              </template>

              <template #bandLabel-header="{ column }">
                <StationLogSortableHeader label="Band" :column="column" />
              </template>
              <template #bandLabel-cell="{ row }">
                <span v-if="row.original.bandLabel === '—'" class="text-muted">—</span>
                <span v-else class="v4-log-band-pill">{{ row.original.bandLabel }}</span>
              </template>

              <template #modeLabel-header="{ column }">
                <StationLogSortableHeader label="Mode" :column="column" />
              </template>
              <template #modeLabel-cell="{ row }">
                <span v-if="row.original.modeLabel === '—'" class="text-muted">—</span>
                <span v-else class="v4-log-mode-pill">{{ row.original.modeLabel }}</span>
              </template>

              <template #frequencyLabel-header="{ column }">
                <StationLogSortableHeader label="Freq MHz" :column="column" />
              </template>
              <template #frequencyLabel-cell="{ row }">
                <span class="text-[13px] tabular-nums">{{ row.original.frequencyLabel }}</span>
              </template>

              <template #rstLabel-cell="{ row }">
                <span class="text-[13px] tabular-nums">{{ row.original.rstLabel }}</span>
              </template>

              <template #potaLabel-header="{ column }">
                <StationLogSortableHeader label="POTA" :column="column" />
              </template>
              <template #potaLabel-cell="{ row }">
                <span v-if="row.original.potaLabel === '—'" class="text-muted">—</span>
                <span v-else class="v4-log-pota-pill">{{ row.original.potaLabel }}</span>
              </template>

              <template #qrz-cell="{ row }">
                <span class="v4-log-status-badge inline-flex items-center gap-1 text-xs" :data-tone="row.original.qrzBadge.tone">
                  <UIcon :name="row.original.qrzBadge.icon" class="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{{ row.original.qrzBadge.label }}</span>
                </span>
              </template>

              <template #qsl-cell="{ row }">
                <span class="v4-log-status-badge inline-flex items-center gap-1 text-xs" :data-tone="row.original.qslBadge.tone">
                  <UIcon :name="row.original.qslBadge.icon" class="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{{ row.original.qslBadge.label }}</span>
                </span>
              </template>

              <template #notesLabel-cell="{ row }">
                <span class="block max-w-[12rem] truncate text-xs" :title="row.original.comment">
                  {{ row.original.notesLabel }}
                </span>
              </template>

              <template #actions-cell="{ row }">
                <div class="v4-log-row-actions flex items-center justify-end gap-0.5" @click.stop>
                  <UButton
                    icon="i-lucide-pencil"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :aria-label="`Edit ${row.original.theirCallsign}`"
                    @click="openEdit(row.original)"
                  />
                  <UDropdownMenu
                    :items="
                      stationLogRowMenuItems({
                        qso: row.original,
                        lookedUpName: lookedUpLogName(row.original),
                        onSaveLookedUpName: () => {
                          const name = lookedUpLogName(row.original);

                          if (name) {
                            void updateQso({ ...row.original, theirName: name });
                          }
                        },
                        onDuplicate: () => openDuplicate(row.original),
                        onMarkQslSent: () => markQsl([row.original.id], { sent: true }),
                        onMarkQslReceived: () => markQsl([row.original.id], { received: true }),
                        onCopyAdif: () => copyRowAdif(row.original),
                        onDelete: () => requestDeleteSingle(row.original.id),
                      })
                    "
                    :content="{ align: 'end' }"
                  >
                    <UButton
                      icon="i-lucide-ellipsis"
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      :aria-label="`${row.original.theirCallsign} contact actions`"
                    />
                  </UDropdownMenu>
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

      <StationLogEditor
        v-model:open="editorOpen"
        :qso="editingQso"
        :defaults="logDefaults"
        :template="editorTemplate"
        @save="onSave"
      />

      <StationLogStatsDrawer v-model:open="showStats" :summary="summary" :scoped-to-filters="filtersOrSearchActive" />

      <StationLogBulkBar
        v-if="hasBulkSelection"
        :selected-label="selectedCountLabel"
        :qsl-menu-items="bulkQslMenuItems"
        :deleting="isBulkDeleting"
        @export-adif="exportBulkAdif"
        @delete="bulkDeleteOpen = true"
        @dismiss="clearRowSelection"
      />

      <UModal
        v-model:open="bulkDeleteOpen"
        title="Delete contacts"
        :description="bulkDeleteDescription"
        :ui="{ footer: 'justify-end' }"
      >
        <template #footer="{ close }">
          <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
          <UButton color="error" label="Delete" :loading="isBulkDeleting" @click="confirmBulkDelete" />
        </template>
      </UModal>
    </div>
  </AppPage>
</template>

<script setup lang="ts">
import type { DropdownMenuItem, SplitterItem, TableColumn, TableRow } from '@nuxt/ui';
import { h, resolveComponent } from 'vue';
import { contactAntennaLabel } from '~/utils/antenna-station';
import { myCoordinatesFromSavedStation } from '~/utils/station-log-qso-location';
import { formatFrequencyMHz } from '~/utils/channel-edit';
import type { StationLogQso, StationLogQsoInput } from '~/utils/station-log-db';
import { locationKeyForQso } from '~/utils/station-log-map';
import { stationLogQrzBadge, stationLogQslBadge } from '~/utils/station-log-badges';
import { duplicateStationLogQsoInput } from '~/utils/station-log-duplicate';
import {
  DEFAULT_STATION_LOG_FILTERS,
  hasActiveStationLogFilters,
  sortStationLogDisplayRows,
  stationLogQuickFilterPills,
  type StationLogQuickFilterPill,
} from '~/utils/station-log-filters';
import { stationLogRowMenuItems } from '~/utils/station-log-row-menu';
import {
  readStationLogTableSettings,
  writeStationLogTableSettings,
} from '~/utils/station-log-table-settings';
import { logPageShortcutAction } from '~/utils/log-page-shortcuts';
import { MAP_PAGE_QSO_QUERY, parseMapPageDeepLinkId } from '~/utils/map-page-deep-links';
import { isOverlayOpenInDocument } from '~/utils/keyboard-typing-target';
import {
  stationLogBandLabel,
  stationLogModeLabel,
  stationLogPotaRef,
  summarizeStationLog,
} from '~/utils/station-log-summary';
import { LOG_PAGE_HELP, logPageStatusLine } from '~/utils/log-page-status';
import { useCallsignNames } from '~/composables/useCallsignNames';
import { lookupSourceLabel } from '~/utils/callsign-names-display';

const UCheckbox = resolveComponent('UCheckbox');

useHead({ title: 'Log' });

const tableSettings = readStationLogTableSettings();

const route = useRoute();

const {
  qsos,
  filteredQsos,
  isLoading,
  error,
  search,
  filters,
  refresh,
  createQso,
  updateQso,
  setQsosQsl,
  removeQsosWithUndo,
  copyQsoAdif,
  exportAdif,
  importAdif,
} = useStationLog();

const { settings: callsignSettings, entryFor, requestVisible } = useCallsignNames();

function lookedUpLogName(qso: StationLogQso): string | undefined {
  if (qso.theirName?.trim() || !callsignSettings.value.enabled) {
    return undefined;
  }

  return entryFor(qso.theirCallsign)?.name?.trim();
}

function lookedUpLogTooltip(qso: StationLogQso): string | undefined {
  const entry = callsignSettings.value.enabled ? entryFor(qso.theirCallsign) : undefined;
  const name = entry?.name?.trim();

  if (!name) {
    return undefined;
  }

  const source = entry?.source ? lookupSourceLabel(entry.source) : 'Lookup';

  return `${name} (from ${source}, not saved to this contact)`;
}

watch(
  filteredQsos,
  (rows) => {
    requestVisible(rows.map((qso) => qso.theirCallsign));
  },
  { immediate: true },
);

const { antennas, stations, selected: selectedAntenna, selectedStation } = useStationAntennas();
const { radios } = useSavedRadios();

const isExporting = ref(false);
const isImporting = ref(false);
const isBulkDeleting = ref(false);
const showMap = ref(tableSettings.showMap);
const showStats = ref(false);
const sorting = ref(tableSettings.sorting);
const columnVisibility = ref<Record<string, boolean>>({
  radioLabel: tableSettings.columnVisibility.radioLabel,
  antennaLabel: tableSettings.columnVisibility.antennaLabel,
});

const contactsScroll = useTemplateRef<HTMLElement>('contactsScroll');
const logToolbarRef = useTemplateRef('logToolbarRef');
const logTable = useTemplateRef('logTable');
const { scrolled, onScroll } = useScrolledShadow(contactsScroll);

const filtersOrSearchActive = computed(
  () => hasActiveStationLogFilters(filters.value) || search.value.trim().length > 0,
);

const logPageSubtitle = computed(() =>
  logPageStatusLine({
    totalCount: qsos.value.length,
    visibleCount: filteredQsos.value.length,
    searchActive: search.value.trim().length > 0,
    filtersActive: hasActiveStationLogFilters(filters.value),
    loading: isLoading.value,
    error: error.value ?? undefined,
  }),
);

const summary = computed(() => summarizeStationLog(filteredQsos.value));
const quickFilterPills = computed(() => stationLogQuickFilterPills(qsos.value));

const mapPanes: SplitterItem[] = [
  {
    id: 'map',
    slot: 'map',
    defaultSize: 42,
    minSize: 18,
    maxSize: 85,
    class: 'h-full min-h-0 w-full flex-col overflow-hidden',
  },
  { id: 'contacts', slot: 'contacts', defaultSize: 58, minSize: 15, class: 'h-full min-h-0 w-full flex-col' },
];

const tablePanes: SplitterItem[] = [
  { id: 'contacts', slot: 'contacts', defaultSize: 100, class: 'h-full min-h-0 w-full flex-col' },
];

const splitterItems = computed(() => (showMap.value ? mapPanes : tablePanes));

const editorOpen = ref(false);
const editingQso = ref<StationLogQso | undefined>();
const editorTemplate = ref<Partial<StationLogQsoInput> | undefined>();
const selectedQsoIds = ref<Set<string>>(new Set());
const rowSelection = ref<Record<string, boolean>>({});
const bulkDeleteOpen = ref(false);
const stationLogMapRef = useTemplateRef('stationLogMapRef');

const overlayOpen = computed(() => editorOpen.value || showStats.value || bulkDeleteOpen.value);


interface DisplayQso extends StationLogQso {
  bandLabel: string;
  modeLabel: string;
  frequencyLabel: string;
  rstLabel: string;
  potaLabel: string;
  notesLabel: string;
  radioLabel: string;
  antennaLabel: string;
  qrzBadge: ReturnType<typeof stationLogQrzBadge>;
  qslBadge: ReturnType<typeof stationLogQslBadge>;
}

const displayQsos = computed<DisplayQso[]>(() => {
  const rows = filteredQsos.value.map((qso) => ({
    ...qso,
    bandLabel: stationLogBandLabel(qso),
    modeLabel: qso.submode ? `${qso.mode}/${qso.submode}` : qso.mode,
    frequencyLabel: qso.frequencyHz !== undefined ? formatFrequencyMHz(qso.frequencyHz) : '—',
    rstLabel: [qso.rstSent, qso.rstReceived].filter(Boolean).join(' / ') || '—',
    potaLabel: stationLogPotaRef(qso) || '—',
    notesLabel: qso.comment || '—',
    radioLabel: qso.myRig || '—',
    antennaLabel: qso.myAntenna || '—',
    qrzBadge: stationLogQrzBadge(qso),
    qslBadge: stationLogQslBadge(qso),
  }));

  return sortStationLogDisplayRows(rows, sorting.value);
});

const bandFilterOptions = computed(() => {
  const bands = new Set<string>();

  for (const qso of qsos.value) {
    const band = stationLogBandLabel(qso);

    if (band !== '—') {
      bands.add(band);
    }
  }

  return [...bands].sort().map((value) => ({ label: value, value }));
});

const modeFilterOptions = computed(() => {
  const modes = new Set<string>();

  for (const qso of qsos.value) {
    const mode = stationLogModeLabel(qso);

    if (mode !== '—') {
      modes.add(mode);
    }
  }

  return [...modes].sort().map((value) => ({ label: value, value }));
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

const selectedRowIds = computed(() =>
  Object.entries(rowSelection.value)
    .filter(([, selected]) => selected)
    .map(([id]) => id),
);

const selectedCount = computed(() => selectedRowIds.value.length);
const hasBulkSelection = computed(() => selectedCount.value > 0);
const selectedCountLabel = computed(() =>
  selectedCount.value === 1 ? '1 selected' : `${selectedCount.value} selected`,
);

const bulkDeleteDescription = computed(() => {
  if (selectedCount.value === 1) {
    return 'Delete this contact from the station log?';
  }

  return `Delete ${selectedCount.value} contacts from the station log?`;
});

const tableMeta = computed(() => {
  void selectedQsoIds.value;
  void rowSelection.value;

  return {
    class: {
      tr: (row: TableRow<DisplayQso>) => {
        const selected = row.getIsSelected() || selectedQsoIds.value.has(row.original.id);

        return selected ? 'v4-log-row-selected' : '';
      },
    },
  };
});

const columns = computed<TableColumn<DisplayQso>[]>(() => [
  {
    id: 'select',
    enableHiding: false,
    enableSorting: false,
    header: ({ table }) =>
      h(UCheckbox, {
        modelValue: table.getIsSomePageRowsSelected() ? 'indeterminate' : table.getIsAllPageRowsSelected(),
        'onUpdate:modelValue': (value: boolean | 'indeterminate') => {
          table.toggleAllPageRowsSelected(!!value);
        },
        'aria-label': 'Select all contacts',
        onClick: (event: Event) => {
          event.stopPropagation();
        },
      }),
    cell: ({ row }) =>
      h(UCheckbox, {
        modelValue: row.getIsSelected(),
        'onUpdate:modelValue': (value: boolean | 'indeterminate') => {
          row.toggleSelected(!!value);
        },
        'aria-label': `Select ${row.original.theirCallsign}`,
        onClick: (event: Event) => {
          event.stopPropagation();
        },
      }),
  },
  { accessorKey: 'startedAt', header: 'Time UTC' },
  { accessorKey: 'theirCallsign', header: 'Callsign' },
  { accessorKey: 'bandLabel', header: 'Band' },
  { accessorKey: 'modeLabel', header: 'Mode' },
  { accessorKey: 'frequencyLabel', header: 'Freq MHz' },
  { accessorKey: 'rstLabel', header: 'RST S/R', enableSorting: false },
  { accessorKey: 'potaLabel', header: 'POTA' },
  { id: 'qrz', header: 'QRZ', enableSorting: false },
  { id: 'qsl', header: 'QSL', enableSorting: false },
  { accessorKey: 'notesLabel', header: 'Notes', enableSorting: false },
  { accessorKey: 'radioLabel', header: 'Radio', enableSorting: false },
  { accessorKey: 'antennaLabel', header: 'Antenna', enableSorting: false },
  {
    id: 'actions',
    header: '',
    enableSorting: false,
    enableHiding: false,
    meta: {
      class: {
        th: 'v4-log-actions-col',
        td: 'v4-log-actions-col',
      },
    },
  },
]);

const columnMenuItems = computed(() => {
  const api = logTable.value?.tableApi;
  void columnVisibility.value;

  if (!api) {
    return [];
  }

  return api
    .getAllColumns()
    .filter((column) => column.getCanHide())
    .map((column) => ({
      label: typeof column.columnDef.header === 'string' ? column.columnDef.header : column.id,
      type: 'checkbox' as const,
      checked: column.getIsVisible(),
      onUpdateChecked(checked: boolean) {
        api.getColumn(column.id)?.toggleVisibility(checked);
      },
      onSelect(event: Event) {
        event.preventDefault();
      },
    }));
});

const adifMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Import ADIF…',
      icon: 'i-lucide-file-up',
      onSelect: () => {
        void onImportAdif();
      },
    },
    {
      label: 'Export all ADIF',
      icon: 'i-lucide-file-down',
      onSelect: () => {
        void onExportAdif();
      },
    },
    {
      label: 'Export filtered ADIF',
      icon: 'i-lucide-file-down',
      onSelect: () => {
        void onExportFilteredAdif();
      },
    },
  ],
]);

const bulkQslMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Mark sent',
      icon: 'i-lucide-arrow-up',
      onSelect: () => {
        void markQsl(selectedRowIds.value, { sent: true });
      },
    },
    {
      label: 'Mark received',
      icon: 'i-lucide-arrow-down',
      onSelect: () => {
        void markQsl(selectedRowIds.value, { received: true });
      },
    },
    {
      label: 'Mark both',
      icon: 'i-lucide-check',
      onSelect: () => {
        void markQsl(selectedRowIds.value, { sent: true, received: true });
      },
    },
  ],
]);

watch([showMap, sorting, columnVisibility], () => {
  writeStationLogTableSettings({
    showMap: showMap.value,
    sorting: sorting.value,
    columnVisibility: {
      radioLabel: columnVisibility.value.radioLabel === true,
      antennaLabel: columnVisibility.value.antennaLabel === true,
    },
  });
}, { deep: true });

function resetLogFilters(): void {
  search.value = '';
  filters.value = { ...DEFAULT_STATION_LOG_FILTERS };
}

function onToggleQuickFilter(pill: StationLogQuickFilterPill): void {
  if (pill.kind === 'band') {
    const bands = new Set(filters.value.bands);

    if (bands.has(pill.value)) {
      bands.delete(pill.value);
    } else {
      bands.add(pill.value);
    }

    filters.value = { ...filters.value, bands: [...bands] };
    return;
  }

  const modes = new Set(filters.value.modes);

  if (modes.has(pill.value)) {
    modes.delete(pill.value);
  } else {
    modes.add(pill.value);
  }

  filters.value = { ...filters.value, modes: [...modes] };
}

function clearRowSelection(): void {
  rowSelection.value = {};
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

function applyLogDeepLinkFromRoute(): void {
  const qsoId = parseMapPageDeepLinkId(route.query[MAP_PAGE_QSO_QUERY]);

  if (!qsoId) {
    return;
  }

  const qso = qsos.value.find((entry) => entry.id === qsoId);

  if (!qso) {
    return;
  }

  applyContactSelection([qsoId]);
  openEdit(qso);
  const nextQuery = { ...route.query };
  delete nextQuery[MAP_PAGE_QSO_QUERY];
  void Promise.resolve(navigateTo({ path: route.path, query: nextQuery }, { replace: true })).catch(() => {
    // A newer navigation superseded stripping the deep-link query.
  });
}

watch(
  () => [route.query[MAP_PAGE_QSO_QUERY], qsos.value.length] as const,
  () => {
    applyLogDeepLinkFromRoute();
  },
);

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
  if (ids.length > 0 && ids.every((id) => selectedQsoIds.value.has(id)) && selectedQsoIds.value.size === ids.length) {
    clearContactSelection();
    return;
  }

  applyContactSelection(ids);
}

function onSelectContact(event: Event, row: TableRow<DisplayQso>): void {
  const target = event.target;

  if (
    target instanceof Element &&
    target.closest('button, a, input, [role="checkbox"], [role="menuitem"], .v4-log-row-actions')
  ) {
    return;
  }

  toggleContactSelection([row.original.id]);
}

function onMapPick(payload: { qsoIds: string[] }): void {
  toggleContactSelection(payload.qsoIds);
}

function onLogKeydown(event: KeyboardEvent): void {
  const action = logPageShortcutAction(event, { overlayOpen: overlayOpen.value || isOverlayOpenInDocument() });

  if (!action) {
    return;
  }

  event.preventDefault();

  if (action === 'clear-selection') {
    clearContactSelection();
    clearRowSelection();
    return;
  }

  if (action === 'focus-search') {
    logToolbarRef.value?.focusSearchInput();
    return;
  }

  if (action === 'new-contact') {
    openCreate();
    return;
  }

  if (action === 'toggle-map') {
    showMap.value = !showMap.value;
  }
}

function openCreate(): void {
  editingQso.value = undefined;
  editorTemplate.value = undefined;
  editorOpen.value = true;
}

function openEdit(qso: StationLogQso): void {
  editingQso.value = qso;
  editorTemplate.value = undefined;
  editorOpen.value = true;
}

function openDuplicate(qso: StationLogQso): void {
  editingQso.value = undefined;
  editorTemplate.value = duplicateStationLogQsoInput(qso);
  editorOpen.value = true;
}

async function markQsl(ids: readonly string[], patch: { sent?: boolean; received?: boolean }): Promise<void> {
  try {
    await setQsosQsl(ids, patch);
  } catch {
    // Toast is shown by the composable.
  }
}

async function copyRowAdif(qso: StationLogQso): Promise<void> {
  try {
    await copyQsoAdif(qso);
  } catch {
    // Toast is shown by the composable.
  }
}

function pruneSelection(ids: readonly string[]): void {
  const removed = new Set(ids);
  rowSelection.value = Object.fromEntries(Object.entries(rowSelection.value).filter(([id]) => !removed.has(id)));
  selectedQsoIds.value = new Set([...selectedQsoIds.value].filter((id) => !removed.has(id)));
}

async function requestDeleteSingle(id: string): Promise<void> {
  try {
    await removeQsosWithUndo([id]);
    pruneSelection([id]);
  } catch {
    // Toast is shown by the composable.
  }
}

async function confirmBulkDelete(): Promise<void> {
  const ids = selectedRowIds.value;
  isBulkDeleting.value = true;

  try {
    await removeQsosWithUndo(ids);
    bulkDeleteOpen.value = false;
    pruneSelection(ids);
  } catch {
    // Toast is shown by the composable.
  } finally {
    isBulkDeleting.value = false;
  }
}

async function exportBulkAdif(): Promise<void> {
  const ids = new Set(selectedRowIds.value);
  const subset = qsos.value.filter((qso) => ids.has(qso.id));
  isExporting.value = true;

  try {
    await exportAdif(subset);
  } catch {
    // Toast is shown by the composable.
  } finally {
    isExporting.value = false;
  }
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
    editorTemplate.value = undefined;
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

async function onExportFilteredAdif(): Promise<void> {
  isExporting.value = true;

  try {
    await exportAdif(filteredQsos.value);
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
  applyLogDeepLinkFromRoute();

  if (import.meta.client) {
    window.addEventListener('keydown', onLogKeydown);
  }
});

onUnmounted(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', onLogKeydown);
  }
});
</script>
