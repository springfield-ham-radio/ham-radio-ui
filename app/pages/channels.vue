<script setup lang="ts">
import { RadioChannelId, type RadioChannel } from '@springfield/ham-radio-api';
import type { DropdownMenuItem, SplitterItem, TableColumn, TableRow } from '@nuxt/ui';
import { h, resolveComponent } from 'vue';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { importExportContext } from '~/importExport/registry';
import { useImportExportRunner } from '~/importExport/runner';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { HOME_STATION_ID } from '~/utils/antenna-station';
import { formatChannelLocation, sortChannelsByLocation } from '~/utils/channel-location';
import { addToRadioDevFixture } from '~/utils/add-to-radio-dev-fixture';
import {
  addToRadioRowsWithoutErrors,
  addToRadioValidationRows,
  channelFitsRadio,
  validateChannelForRadio,
  type ChannelValidationFinding,
} from '~/utils/channel-validation';
import { formatFrequencyMHz, programLibraryChannelsIntoSlots } from '~/utils/channel-edit';
import { ALL_CHANNELS_TAB_ID, isTripChannelGroup } from '~/utils/channel-groups';
import type { ChannelPackDocument, ChannelPackMetadata } from '~/utils/channel-pack';
import {
  CHANNEL_PACK_FIXTURE_URL,
  isChannelPackSourceUrl,
  isHttpsSourceUrl,
} from '~/utils/channel-pack-fetch';
import {
  anchorIdIfStillVisible,
  applyMacRowSelection,
  type MacSelectionModifiers,
} from '~/utils/mac-row-selection';
import { isPredefinedChannelId, predefinedChannelsForGroup } from '~/utils/predefined-channel-groups';
import { channelHasLinkedNode, linkedNodeBadges } from '~/utils/linked-nodes';
import { formatSavedTone, type RepeaterUse, type SavedChannel } from '~/utils/saved-channels-db';
import { bandNameForFrequency } from '~/utils/transmit-privileges';
import {
  buildLibraryPrintDocument,
  emptyPrintReason,
  printScopeSummary,
  resolvePrintRows,
  type ChannelPrintLibraryRow,
} from '~/utils/channel-print';
import {
  channelMapRangeRadiusKm,
  formatChannelMapRangeDisplay,
  parseChannelMapRangeRadius,
} from '~/utils/channel-map';
import {
  libraryBandFilterItems,
  libraryRadiusFilterAvailable,
  matchesLibraryBandFilter,
  matchesLibraryLinkedFilter,
  matchesLibraryOnAirFilter,
  matchesLibraryRadiusFilter,
  channelsForLibraryExport,
  selectionVisibleOnly,
  type ChannelLinkedFilter,
  type ChannelOnAirFilter,
  type ChannelTripOpenFilter,
  uniqueLibraryBandTokens,
} from '~/utils/channel-library-filters';
import {
  readChannelLibraryFilterSettings,
  writeChannelLibraryFilterSettings,
} from '~/utils/channel-library-filter-settings';
import {
  readChannelMapSettings,
  writeChannelMapSettings,
} from '~/utils/channel-map-settings';
import {
  defaultDistanceStartId,
  formatTripDistance,
  orderTripChannels,
  parseTypedTripCoordinates,
  stationStartPoint,
  trimTripChannels,
  tripDistanceKm,
  TRIP_START_COORDINATES,
  TRIP_START_NONE,
} from '~/utils/trip-channels';
import { landingDevFixture, LANDING_STATION_BUCKMAN_ID } from '~/utils/landing-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { useLandingReady } from '~/composables/useLandingReady';
import {
  CHANNELS_PAGE_HELP,
  channelsPageLibraryChannelCount,
  channelsPageStatusLine,
} from '~/utils/channels-page-status';
import {
  defaultLibraryDuplicateRemovalIds,
  findLibraryDuplicateGroups,
} from '~/utils/channel-duplicates';
import type { DuplicateSlideoverEntry } from '~/components/ChannelDuplicatesSlideover.vue';
import { formatCombinedChannelTone } from '~/utils/channel-combined-tone';
import { formatDuplicateGroupSignature } from '~/utils/channel-duplicate-signature';
import {
  hasActiveChannelLibraryFilters,
  isFilteredEmptyState,
  isLibraryScopeEmpty,
  type ChannelLibraryToolbarFilters,
} from '~/utils/channel-library-filter-ui';
import { DEFAULT_CHANNEL_LIBRARY_FILTER_SETTINGS } from '~/utils/channel-library-filters';

useHead({ title: 'Channels' });

const UCheckbox = resolveComponent('UCheckbox');

const {
  channels,
  filteredChannels,
  channelsForGroup,
  isLoading,
  error,
  search,
  refresh,
  createChannel,
  updateChannel,
  removeChannel,
  removeChannels,
  removeChannelsWithUndo,
  groups,
  activeGroupId,
  activeGroup,
  createGroup,
  renameGroup,
  removeGroup,
  defaultPackMetadataForGroup,
  computePackImportPreview,
  exportChannelPack,
  applyChannelPackImport,
  csvMappingOpen,
  csvPreviewOpen,
  csvImportApplying,
  pendingCsvText,
  pendingCsvFileName,
  pendingCsvPreview,
  confirmCsvColumnMapping,
  remapLibraryCsvImport,
  applyLibraryCsvImport,
} = useSavedChannels();

const route = useRoute();
const landingFixtureActive = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));
const { settled: onboardingSettled } = useOnboarding();
const { addTargets, seedAddToRadioDevFixture } = useRadio();
const { radios } = useSavedRadios();
const { choiceForRadio, assessmentFor, amateurIdentity, amateurCallSignOptions } = useOperatorLicense();
const { openPrintDialog, registerLibraryProvider, unregisterLibraryProvider } = useChannelPrint();
const addToRadioFixtureActive = computed(() => import.meta.dev && route.query.fixture === 'add-to-radio');
const importExportFixtureActive = computed(() => import.meta.dev && route.query.fixture === 'import-export');
const channelPackFixtureActive = computed(() => import.meta.dev && route.query.fixture === 'channel-pack-import');
const channelPackUrlFixtureActive = computed(() => import.meta.dev && route.query.fixture === 'channel-pack-url');

watch(addToRadioFixtureActive, (active) => {
  if (active) {
    void seedAddToRadioDevFixture();
  }
});
const { entry, run } = useImportExportRunner();
const addToRadio = entry(IMPORT_EXPORT_IDS.addToRadio);
const { focusedCardId } = useRadioBoard();
const { stations, selectedStationId } = useStationAntennas();
const { unit: storedDistanceUnit } = useDistanceUnit();
const { formatDate } = useTimeFormat();
const distanceUnit = computed(() => (landingFixtureActive.value ? 'mi' : storedDistanceUnit.value));
const distanceStations = computed(() =>
  landingFixtureActive.value ? landingDevFixture().stations : stations.value,
);

const importExportOpen = ref(false);
const importExportPendingId = ref<string | undefined>();
const packExportOpen = ref(false);
const packExportSaving = ref(false);
const packPreviewOpen = ref(false);
const packApplying = ref(false);
const pendingPack = shallowRef<ChannelPackDocument | null>(null);
const packImportGroupName = ref('');
const packImportSourceUrl = ref<string | undefined>();
const packUrlOpen = ref(false);
const packUpdateOpen = ref(false);

watch(
  importExportFixtureActive,
  (active) => {
    if (active) {
      importExportOpen.value = true;
    }
  },
  { immediate: true },
);

async function openSamplePackFixture(): Promise<void> {
  const response = await fetch('/fixtures/sample-club.hpack');

  if (!response.ok) {
    return;
  }

  const { parseChannelPack } = await import('~/utils/channel-pack');
  const pack = parseChannelPack(await response.text());
  beginPackImport(pack);
}

watch(
  channelPackFixtureActive,
  (active) => {
    if (active) {
      void openSamplePackFixture();
    }
  },
  { immediate: true },
);

watch(
  channelPackUrlFixtureActive,
  (active) => {
    if (active) {
      packUrlOpen.value = true;
    }
  },
  { immediate: true },
);

const packExportMetadata = computed(() =>
  activeGroup.value && !activeGroup.value.builtin ? defaultPackMetadataForGroup(activeGroup.value) : null,
);
const packExportChannels = computed(() =>
  activeGroup.value && !activeGroup.value.builtin ? channelsForGroup(activeGroup.value.id) : [],
);
const packImportPreview = computed(() =>
  pendingPack.value ? computePackImportPreview(pendingPack.value, packImportGroupName.value) : null,
);
const activePackMetadataLine = computed(() => {
  const group = activeGroup.value;

  if (!group || group.builtin) {
    return undefined;
  }

  if (!group.packVersion && !group.packUpdated) {
    return undefined;
  }

  const version = group.packVersion ? `version ${group.packVersion}` : 'version —';
  const updated = group.packUpdated ? `updated ${formatDate(group.packUpdated)}` : 'updated —';

  return `${version} · ${updated}`;
});
const channelsPageSubtitle = computed(() =>
  channelsPageStatusLine({
    channelCount: channelsPageLibraryChannelCount(
      channels.value.length,
      groups.value
        .filter((group) => group.builtin)
        .map((group) => predefinedChannelsForGroup(group.id)?.length ?? 0),
    ),
    groupCount: groups.value.length,
    packMetadata: activePackMetadataLine.value,
  }),
);
const channelTableScroll = useTemplateRef<HTMLElement>('channelTableScroll');
const { scrolled, onScroll } = useScrolledShadow(channelTableScroll);
const packImportSourceUrlNotice = computed(() => {
  const next = packImportSourceUrl.value?.trim();
  const preview = packImportPreview.value;

  if (!next || preview?.resolution.action !== 'update') {
    return undefined;
  }

  const groupId = preview.resolution.groupId;
  const group = groups.value.find((candidate) => candidate.id === groupId);
  const previous = group?.packSourceUrl?.trim();

  if (!previous || previous === next) {
    return undefined;
  }

  return `Source URL will change from ${previous} to ${next}.`;
});
const isAddingToRadio = ref(false);
const editorOpen = ref(false);
const editingChannel = ref<SavedChannel | undefined>();
const addToRadioOpen = ref(false);
const fitCheckRadioId = shallowRef('none');
const fitCheckInitialized = shallowRef(false);
const fitsThisRadio = shallowRef(false);
const rowSelection = ref<Record<string, boolean>>({});
const selectionAnchorId = shallowRef<string | undefined>();
let ignoreNextCheckboxToggle = false;
const groupNameOpen = shallowRef(false);
const groupNameMode = shallowRef<'empty' | 'selection' | 'rename' | 'trip'>('empty');
const distanceStartId = ref(TRIP_START_NONE);
const distanceStartChosen = ref(false);
const distanceLatitudeText = ref('');
const distanceLongitudeText = ref('');
const sorting = ref<{ id: string; desc: boolean }[]>([]);
const columnVisibility = ref<Record<string, boolean>>({ txTone: false, rxTone: false });

const channelTableHeaderClass =
  'px-2 py-2 text-xs font-semibold tracking-normal text-highlighted whitespace-nowrap';
const channelTableDataClass = 'text-[13px] align-middle';
const channelTableNumClass = `${channelTableDataClass} tabular-nums text-end`;
const table = useTemplateRef<{
  tableApi: {
    getAllColumns: () => Array<{
      id: string;
      columnDef: { header?: unknown };
      getCanHide: () => boolean;
      getIsVisible: () => boolean;
    }>;
    getColumn: (id: string) => { toggleVisibility: (visible: boolean) => void } | undefined;
    getRowModel?: () => { rows: Array<{ id: string }> };
  };
}>('table');
const tripOpenFilter = ref<ChannelTripOpenFilter>('all');
const isSavingGroup = shallowRef(false);
const removeGroupOpen = shallowRef(false);
const isRemovingGroup = shallowRef(false);
const deleteChannelsOpen = shallowRef(false);
const duplicatesOpen = ref(false);
const duplicateRemoveOpen = ref(false);
const duplicateSelectedIds = ref(new Set<string>());
const isRemovingDuplicates = ref(false);
const isDeletingChannels = shallowRef(false);
type ChannelLibraryCreateAction = 'add-channel' | 'empty-group' | 'trip-group';

const channelCreateAction = useState<ChannelLibraryCreateAction>('channel-library-create-action', () => 'add-channel');
const libraryFilterSettings = ref(readChannelLibraryFilterSettings());
const selectedBandTokens = computed({
  get: () => libraryFilterSettings.value.bands,
  set: (bands: string[]) => {
    libraryFilterSettings.value = { ...libraryFilterSettings.value, bands };
    writeChannelLibraryFilterSettings(libraryFilterSettings.value);
  },
});
const onAirFilter = computed({
  get: () => libraryFilterSettings.value.onAir,
  set: (onAir: ChannelOnAirFilter) => {
    libraryFilterSettings.value = { ...libraryFilterSettings.value, onAir };
    writeChannelLibraryFilterSettings(libraryFilterSettings.value);
  },
});
const onAirFilterItems = [
  { label: 'All', value: 'all' as const },
  { label: 'On-air', value: 'on-air' as const },
  { label: 'Off-air', value: 'off-air' as const },
];
const onAirFilterToggle = computed({
  get: () => onAirFilter.value,
  set: (onAir: ChannelOnAirFilter | null | undefined) => {
    commitRequiredToggleGroupValue(onAir, (value) => {
      onAirFilter.value = value;
    });
  },
});
const withinRange = ref(false);
const linkedFilter = ref<ChannelLinkedFilter>('all');
const linkedFilterToggle = requiredToggleGroupModel(
  () => linkedFilter.value,
  (value) => {
    linkedFilter.value = value;
  },
);
const linkedFilterItems = [
  { label: 'All', value: 'all' as const },
  { label: 'Linked', value: 'linked-only' as const },
];
const tripOpenFilterItems = [
  { label: 'All', value: 'all' as const },
  { label: 'Open use only', value: 'open-only' as const },
];
const tripOpenFilterToggle = requiredToggleGroupModel(
  () => tripOpenFilter.value,
  (value) => {
    tripOpenFilter.value = value;
  },
);
const channelMapSettings = ref(readChannelMapSettings());
const showMap = computed({
  get: () => channelMapSettings.value.open,
  set(open: boolean) {
    channelMapSettings.value = { ...channelMapSettings.value, open };
    writeChannelMapSettings(channelMapSettings.value);
  },
});
const mapRangeText = ref(
  channelMapSettings.value.rangeRadiusKm !== undefined
    ? formatChannelMapRangeDisplay(channelMapSettings.value.rangeRadiusKm, distanceUnit.value)
    : '',
);
const highlightedChannelId = ref<string>();
const hoveredChannelId = ref<string>();

const mapRangeRadiusKm = computed(() =>
  channelMapRangeRadiusKm(parseChannelMapRangeRadius(mapRangeText.value), distanceUnit.value),
);

const mapPanes: SplitterItem[] = [
  {
    id: 'map',
    slot: 'map',
    defaultSize: 42,
    minSize: 18,
    maxSize: 85,
    class: 'h-full min-h-0 w-full flex-col overflow-hidden',
  },
  {
    id: 'channels',
    slot: 'channels',
    defaultSize: 58,
    minSize: 15,
    class: 'h-full min-h-0 w-full flex-col',
  },
];

const tablePanes: SplitterItem[] = [
  { id: 'channels', slot: 'channels', defaultSize: 100, class: 'h-full min-h-0 w-full flex-col' },
];

const splitterItems = computed(() => (showMap.value ? mapPanes : tablePanes));

const tableMeta = computed(() => {
  void highlightedChannelId.value;

  return {
    class: {
      tr: (row: TableRow<DisplaySavedChannel>) => {
        const highlight = String(row.original.id) === highlightedChannelId.value;
        const interactive = builtinGroup.value ? '' : 'cursor-pointer group';

        return [interactive, highlight ? 'v4-channels-row-highlight' : ''].filter(Boolean).join(' ');
      },
    },
  };
});

interface DisplaySavedChannel extends SavedChannel {
  band: string;
  distanceKm?: number;
  distanceLabel: string;
  fitFindings: ChannelValidationFinding[];
}

const isTripGroup = computed(() => isTripChannelGroup(activeGroup.value));
const distanceStartPoint = computed(() => {
  if (distanceStartId.value === TRIP_START_COORDINATES) {
    return parseTypedTripCoordinates(distanceLatitudeText.value, distanceLongitudeText.value);
  }

  const station = distanceStations.value.find((entry) => entry.id === distanceStartId.value);
  return station ? stationStartPoint(station) : undefined;
});
const scopedChannels = computed(() => channelsForGroup(activeGroupId.value));
const libraryDuplicateGroups = computed(() => findLibraryDuplicateGroups(scopedChannels.value));
const groupTabCounts = computed<Record<string, number>>(() => {
  const counts: Record<string, number> = {
    [ALL_CHANNELS_TAB_ID]: channelsPageLibraryChannelCount(
      channels.value.length,
      groups.value
        .filter((group) => group.builtin)
        .map((group) => predefinedChannelsForGroup(group.id)?.length ?? 0),
    ),
  };

  for (const group of groups.value) {
    counts[group.id] = channelsForGroup(group.id).length;
  }

  return counts;
});

const toolbarFiltersState = computed<ChannelLibraryToolbarFilters>(() => ({
  search: search.value,
  librarySettings: libraryFilterSettings.value,
  linkedFilter: linkedFilter.value,
  withinRange: withinRange.value,
  fitsThisRadio: fitsThisRadio.value,
  fitCheckRadioSelected: Boolean(selectedFitTarget.value),
  tripOpenFilter: tripOpenFilter.value,
  mapRangeActive: parseChannelMapRangeRadius(mapRangeText.value) !== undefined,
}));

const hasActiveLibraryFilters = computed(() => hasActiveChannelLibraryFilters(toolbarFiltersState.value));

const filteredCountLabel = computed(
  () => `${displayChannels.value.length} of ${filteredChannels.value.length}`,
);

const showFilteredEmpty = computed(() =>
  isFilteredEmptyState(
    displayChannels.value.length,
    filteredChannels.value.length,
    hasActiveLibraryFilters.value,
  ),
);

const showLibraryScopeEmpty = computed(() =>
  isLibraryScopeEmpty(filteredChannels.value.length) && !hasActiveLibraryFilters.value,
);

const searchField = useTemplateRef<{ $el?: HTMLElement }>('searchField');
const deleteSingleChannel = shallowRef<SavedChannel | undefined>();
const deleteSingleOpen = shallowRef(false);

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true;
  }

  return target.isContentEditable;
}

function onGlobalSearchShortcut(event: KeyboardEvent): void {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }

  if (isTypingTarget(event.target)) {
    return;
  }

  event.preventDefault();
  const root = searchField.value?.$el ?? searchField.value;
  const input = root instanceof HTMLElement ? root.querySelector('input') : undefined;

  input?.focus();
}

function resetLibraryFilters(): void {
  search.value = '';
  libraryFilterSettings.value = { ...DEFAULT_CHANNEL_LIBRARY_FILTER_SETTINGS };
  writeChannelLibraryFilterSettings(libraryFilterSettings.value);
  linkedFilter.value = 'all';
  withinRange.value = false;
  fitsThisRadio.value = false;
  fitCheckRadioId.value = 'none';
  tripOpenFilter.value = 'all';
  mapRangeText.value = '';
}

function requestDeleteSingle(channel: SavedChannel): void {
  deleteSingleChannel.value = channel;
  deleteSingleOpen.value = true;
}

async function confirmDeleteSingleChannel(): Promise<void> {
  const channel = deleteSingleChannel.value;

  if (!channel) {
    return;
  }

  await removeChannel(channel.id);
  deleteSingleOpen.value = false;
  deleteSingleChannel.value = undefined;
}

function rowActionMenuItems(channel: SavedChannel): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Delete',
        icon: 'i-lucide-trash-2',
        color: 'error' as const,
        onSelect() {
          requestDeleteSingle(channel);
        },
      },
    ],
  ];
}

const groupOverflowMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Remove group',
      icon: 'i-lucide-folder-minus',
      color: 'error' as const,
      onSelect() {
        removeGroupOpen.value = true;
      },
    },
  ],
]);

const duplicateSlideoverGroups = computed(() =>
  libraryDuplicateGroups.value.map((group) => ({
    key: group.key,
    signature: formatDuplicateGroupSignature(group.entries[0]!, group.entries.length),
    entries: group.entries.map(
      (channel): DuplicateSlideoverEntry => ({
        id: String(channel.id),
        label: channel.name || 'Unnamed channel',
        sublabel: `RX ${formatFrequencyMHz(channel.receiveFrequency)} · TX ${formatFrequencyMHz(channel.transmitFrequency)} · ${formatSavedTone(channel.transmitTone)} / ${formatSavedTone(channel.receiveTone)}`,
        removable: !isPredefinedChannelId(channel.id),
      }),
    ),
  })),
);
const duplicateRemoveDescription = computed(() => {
  const count = duplicateSelectedIds.value.size;
  return count === 1
    ? 'Remove 1 duplicate channel from the library?'
    : `Remove ${count} duplicate channels from the library?`;
});

function openLibraryDuplicates(): void {
  duplicateSelectedIds.value = new Set(
    libraryDuplicateGroups.value.flatMap((group) => defaultLibraryDuplicateRemovalIds(group)),
  );
  duplicatesOpen.value = true;
}

async function confirmDuplicateRemoval(): Promise<void> {
  const ids = [...duplicateSelectedIds.value].map((id) => RadioChannelId(id));

  if (ids.length === 0) {
    return;
  }

  isRemovingDuplicates.value = true;

  try {
    await removeChannelsWithUndo(ids);
    duplicateRemoveOpen.value = false;
    duplicatesOpen.value = false;
    duplicateSelectedIds.value = new Set();
  } catch {
    // Toast is shown by the composable.
  } finally {
    isRemovingDuplicates.value = false;
  }
}
const libraryBandFilterOptions = computed(() =>
  libraryBandFilterItems(uniqueLibraryBandTokens(scopedChannels.value)),
);
const readyFitTargets = computed(() => addTargets.value.filter((target) => target.ready));
const fitCheckItems = computed(() => [
  { label: 'None', value: 'none' },
  ...readyFitTargets.value.map((target) => ({ label: target.name, value: target.id })),
]);
const selectedFitTarget = computed(() =>
  readyFitTargets.value.find((target) => target.id === fitCheckRadioId.value),
);

function findingsForFitCheck(channel: SavedChannel): ChannelValidationFinding[] {
  const target = selectedFitTarget.value;

  if (!target) {
    return [];
  }

  return validateChannelForRadio(
    channel,
    {
      bands: target.bands,
      memoryMap: target.settingsMemoryMap,
      channelSchema: target.channelSchema,
    },
    licenseForAddTarget(target.id),
  );
}

function onFitCheckRadio(value: string | undefined): void {
  fitCheckRadioId.value = value && value.length > 0 ? value : 'none';
  fitCheckInitialized.value = true;
}

const displayChannels = computed<DisplaySavedChannel[]>(() => {
  let rows = filteredChannels.value.filter((channel) => matchesLibraryLinkedFilter(channel, linkedFilter.value));
  rows = rows.filter((channel) => matchesLibraryBandFilter(channel, selectedBandTokens.value));
  rows = rows.filter((channel) => matchesLibraryOnAirFilter(channel, onAirFilter.value));
  rows = rows.filter((channel) =>
    matchesLibraryRadiusFilter(channel, {
      active: withinRange.value,
      start: distanceStartPoint.value,
      rangeRadiusKm: mapRangeRadiusKm.value,
    }),
  );

  if (addToRadioFixtureActive.value) {
    rows = [...addToRadioDevFixture(), ...rows];
  }

  if (isTripGroup.value) {
    rows = trimTripChannels(rows, {
      band: '',
      openOnly: tripOpenFilter.value === 'open-only',
      onAirOnly: false,
    });
  }

  if (selectedFitTarget.value && fitsThisRadio.value) {
    rows = rows.filter((channel) => channelFitsRadio(findingsForFitCheck(channel)));
  }

  const primarySort = sorting.value[0];

  if (primarySort?.id === 'distance' && distanceStartPoint.value) {
    rows = orderTripChannels(rows, distanceStartPoint.value, primarySort.desc ? 'desc' : 'asc');
  } else if (primarySort?.id === 'location') {
    rows = sortChannelsByLocation(rows, primarySort.desc ? 'desc' : 'asc');
  }

  return rows.map((channel) => {
    const distanceKm = tripDistanceKm(channel, distanceStartPoint.value);

    return {
      ...channel,
      band: bandNameForFrequency(channel.transmitFrequency),
      distanceKm,
      distanceLabel: formatTripDistance(distanceKm, distanceUnit.value),
      fitFindings: findingsForFitCheck(channel),
    };
  });
});

const selectedLibraryChannels = computed(() => {
  const visible = selectionVisibleOnly(
    rowSelection.value,
    displayChannels.value.map((channel) => String(channel.id)),
  );

  return displayChannels.value.filter((channel) => visible[String(channel.id)] === true);
});

const selectedCount = computed(() => selectedLibraryChannels.value.length);
const hasBulkSelection = computed(() => selectedCount.value > 0);
const selectedCountLabel = computed(() =>
  selectedCount.value === 1 ? '1 selected' : `${selectedCount.value} selected`,
);
const radiosWithRoom = computed(() =>
  addTargets.value.filter((target) => target.ready && target.freeSlotNumbers.length > 0),
);
const canAddToRadio = computed(() => selectedCount.value > 0 && radiosWithRoom.value.length > 0);

const addToRadioTooltip = computed(() => {
  if (selectedCount.value === 0) {
    return 'Select saved channels to add';
  }

  if (addTargets.value.length === 0) {
    return 'Open a radio and load its memory first';
  }

  if (!addTargets.value.some((target) => target.ready)) {
    return 'Open a memory file or read from a radio first';
  }

  if (radiosWithRoom.value.length === 0) {
    return 'All memory slots on open radios are programmed';
  }

  return 'Add selected channels to a radio';
});

const builtinGroup = computed(() => activeGroup.value?.builtin === true);
const canEditActiveGroup = computed(() => Boolean(activeGroup.value) && activeGroup.value?.builtin !== true);
const canCheckActivePackUpdates = computed(
  () => canEditActiveGroup.value && isChannelPackSourceUrl(activeGroup.value?.packSourceUrl),
);
const newGroupTooltip = computed(() => {
  if (builtinGroup.value) {
    return 'Built-in groups cannot be changed';
  }

  return selectedCount.value === 0 ? 'Select one or more channels' : 'Create a group from the selected channels';
});
const deleteChannelsTooltip = computed(() => {
  if (builtinGroup.value) {
    return 'Built-in channels cannot be deleted';
  }

  return selectedCount.value === 0 ? 'Select channels to delete' : 'Delete the selected channels from the library';
});
const deleteChannelsDescription = computed(() => {
  const count = selectedCount.value;

  if (count === 1) {
    return 'Delete this channel from the library? It is also removed from every group.';
  }

  return `Delete ${count} channels from the library? They are also removed from every group.`;
});
const channelImportExportContext = computed(() =>
  importExportContext({
    tauri: isTauriRuntime(),
    libraryLocked: builtinGroup.value,
    packExportLocked:
      activeGroupId.value === ALL_CHANNELS_TAB_ID || !activeGroup.value || Boolean(activeGroup.value.builtin),
  }),
);
const exportScopeChannels = computed(() =>
  channelsForLibraryExport({
    selected: selectedLibraryChannels.value,
    visible: displayChannels.value,
    libraryIds: scopedChannels.value.map((channel) => String(channel.id)),
  }),
);
const exportScopeSummary = computed(() => {
  const count = exportScopeChannels.value.length;
  const noun = count === 1 ? 'channel' : 'channels';
  const where =
    selectedCount.value > 0
      ? selectedCountLabel.value.toLowerCase()
      : activeGroup.value
        ? `group “${activeGroup.value.name}”`
        : 'the library';

  if (count === 0) {
    return `No ${noun} in ${where} to export.`;
  }

  return `Exports ${count} ${noun} from ${where}.`;
});
const addChannelTooltip = computed(() =>
  builtinGroup.value ? 'Add a channel from All or a group you created' : 'Add a channel',
);
const channelCreatePrimaryLabel = computed(() => {
  switch (channelCreateAction.value) {
    case 'empty-group':
      return 'New empty group';
    case 'trip-group':
      return 'New trip group';
    default:
      return 'Add channel';
  }
});
const channelCreatePrimaryIcon = computed(() => {
  switch (channelCreateAction.value) {
    case 'empty-group':
      return 'i-lucide-folder-plus';
    case 'trip-group':
      return 'i-lucide-route';
    default:
      return 'i-lucide-plus';
  }
});
const channelCreatePrimaryTooltip = computed(() => {
  switch (channelCreateAction.value) {
    case 'empty-group':
      return 'Create an empty group, then import a CSV to fill it.';
    case 'trip-group':
      return 'Create a trip group, then import a route CSV you exported';
    default:
      return addChannelTooltip.value;
  }
});
const channelCreatePrimaryDisabled = computed(
  () => channelCreateAction.value === 'add-channel' && builtinGroup.value,
);
const channelCreateMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Add channel',
      icon: 'i-lucide-plus',
      disabled: builtinGroup.value,
      description: builtinGroup.value
        ? 'Built-in groups cannot be changed'
        : channelCreateAction.value === 'add-channel'
          ? 'Current'
          : undefined,
      onSelect() {
        runChannelCreateAction('add-channel');
      },
    },
    {
      label: 'New empty group',
      icon: 'i-lucide-folder-plus',
      description: channelCreateAction.value === 'empty-group' ? 'Current' : undefined,
      onSelect() {
        runChannelCreateAction('empty-group');
      },
    },
    {
      label: 'New trip group',
      icon: 'i-lucide-route',
      description: channelCreateAction.value === 'trip-group' ? 'Current' : undefined,
      onSelect() {
        runChannelCreateAction('trip-group');
      },
    },
  ],
]);
const emptyMessage = computed(() => {
  if (linkedFilter.value === 'linked-only') {
    return 'No linked repeaters match. Set Linked to All to see every channel.';
  }

  if (builtinGroup.value) {
    return 'Select rows and choose Add to radio to copy these channels.';
  }

  if (isTripGroup.value) {
    return 'This trip is empty. Import the route CSV you exported, then order it from a start point.';
  }

  return activeGroup.value
    ? 'This group is empty. Add a channel or import a CSV to fill it.'
    : 'No saved channels yet. Add one here, import a RepeaterBook or CHIRP CSV, or save memory channels from the Radio page.';
});
const groupNameTitle = computed(() => {
  if (groupNameMode.value === 'rename') {
    return 'Rename group';
  }

  if (groupNameMode.value === 'trip') {
    return 'New trip group';
  }

  return groupNameMode.value === 'selection' ? 'New group from selection' : 'New empty group';
});
const groupNameDescription = computed(() => {
  if (groupNameMode.value === 'rename') {
    return 'Change the name shown on this group\'s tab.';
  }

  if (groupNameMode.value === 'trip') {
    return 'Name the trip. HamBench creates the group, then opens Import CSV for a route export you already made.';
  }

  if (groupNameMode.value === 'selection') {
    const count = selectedCount.value;
    return count === 1 ? 'Create a group containing the selected channel.' : `Create a group containing ${count} selected channels.`;
  }

  return 'Create an empty group, then import a CSV to fill it.';
});
const groupNameConfirmLabel = computed(() => {
  if (groupNameMode.value === 'rename') {
    return 'Rename';
  }

  return groupNameMode.value === 'trip' ? 'Create trip group' : 'Create group';
});
const groupNamePlaceholder = computed(() => (groupNameMode.value === 'trip' ? 'I-70 to Denver' : 'Travel'));
const groupNameInitial = computed(() => (groupNameMode.value === 'rename' ? activeGroup.value?.name : undefined));
const groupNameExisting = computed(() => {
  if (groupNameMode.value !== 'rename' || !activeGroup.value) {
    return groups.value.map((group) => group.name);
  }

  return groups.value.filter((group) => group.id !== activeGroup.value?.id).map((group) => group.name);
});
const removeGroupDescription = computed(() =>
  activeGroup.value
    ? `Remove ${activeGroup.value.name}? Its channels stay in All and in any other groups.`
    : 'Remove this group? Its channels stay in All.',
);

const columns = computed<TableColumn<DisplaySavedChannel>[]>(() => [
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
        'aria-label': 'Select all saved channels',
        onClick: (event: Event) => {
          event.stopPropagation();
        },
      }),
    cell: ({ row }) =>
      h(
        'span',
        { 'data-channel-row-id': String(row.original.id) },
        h(UCheckbox, {
          modelValue: row.getIsSelected(),
          'onUpdate:modelValue': (value: boolean | 'indeterminate') => {
            onChannelCheckboxUpdate(row, value);
          },
          'aria-label': `Select ${row.original.name || 'saved channel'}`,
          onClick: (event: Event) => {
            onChannelCheckboxClick(event, String(row.original.id));
          },
        }),
      ),
  },
  {
    id: 'name',
    header: 'Name',
    meta: { class: { th: channelTableHeaderClass, td: `${channelTableDataClass} min-w-0` } },
  },
  ...(selectedFitTarget.value
    ? [
        {
          id: 'fit',
          header: 'Fit',
          enableSorting: false,
          meta: { class: { th: channelTableHeaderClass, td: channelTableDataClass } },
        } satisfies TableColumn<DisplaySavedChannel>,
      ]
    : []),
  {
    id: 'callsign',
    header: 'Call sign',
    meta: { class: { th: channelTableHeaderClass, td: channelTableDataClass } },
    cell: ({ row }) => (row.original.kind === 'repeater' ? row.original.callsign ?? '' : ''),
  },
  {
    id: 'location',
    accessorFn: (row: DisplaySavedChannel) => formatChannelLocation(row),
    header: 'Location',
    enableSorting: true,
    meta: { class: { th: channelTableHeaderClass, td: channelTableDataClass } },
    cell: ({ row }) => formatChannelLocation(row.original),
  },
  {
    accessorKey: 'band',
    header: 'Band',
    meta: { class: { th: channelTableHeaderClass, td: channelTableDataClass } },
  },
  {
    id: 'receive',
    header: 'RX (MHz)',
    meta: { class: { th: `${channelTableHeaderClass} text-end`, td: channelTableNumClass } },
    cell: ({ row }) => formatFrequencyMHz(row.original.receiveFrequency),
  },
  {
    id: 'transmit',
    header: 'TX (MHz)',
    meta: { class: { th: `${channelTableHeaderClass} text-end`, td: channelTableNumClass } },
    cell: ({ row }) => formatFrequencyMHz(row.original.transmitFrequency),
  },
  {
    id: 'tone',
    header: 'Tone',
    meta: { class: { th: `${channelTableHeaderClass} text-end`, td: channelTableNumClass } },
    cell: ({ row }) =>
      formatCombinedChannelTone(row.original.transmitTone, row.original.receiveTone),
  },
  {
    id: 'txTone',
    header: 'TX tone',
    meta: { class: { th: `${channelTableHeaderClass} text-end`, td: channelTableNumClass } },
    cell: ({ row }) => formatSavedTone(row.original.transmitTone),
  },
  {
    id: 'rxTone',
    header: 'RX tone',
    meta: { class: { th: `${channelTableHeaderClass} text-end`, td: channelTableNumClass } },
    cell: ({ row }) => formatSavedTone(row.original.receiveTone),
  },
  ...(distanceStartPoint.value
    ? [
        {
          id: 'distance',
          accessorFn: (row: DisplaySavedChannel) => row.distanceKm,
          header: 'Dist',
          enableSorting: true,
          meta: { class: { th: `${channelTableHeaderClass} text-end`, td: channelTableNumClass } },
          cell: ({ row }: { row: { original: DisplaySavedChannel } }) => row.original.distanceLabel,
        },
      ]
    : []),
  {
    id: 'use',
    header: 'Use',
    meta: { class: { th: channelTableHeaderClass, td: channelTableDataClass } },
  },
  {
    id: 'onAir',
    header: 'On-air',
    meta: { class: { th: channelTableHeaderClass, td: channelTableDataClass } },
  },
  {
    id: 'linked',
    header: 'Linked',
    meta: {
      class: {
        th: `${channelTableHeaderClass} min-w-36`,
        td: `${channelTableDataClass} min-w-36 whitespace-nowrap`,
      },
    },
  },
  {
    id: 'actions',
    header: '',
    enableHiding: false,
    enableSorting: false,
    meta: {
      class: {
        th: `v4-channel-actions-col ${channelTableHeaderClass}`,
        td: `v4-channel-actions-col ${channelTableDataClass}`,
      },
    },
  },
]);

const columnMenuItems = computed(() => {
  const api = table.value?.tableApi;
  void columnVisibility.value;
  void columns.value;
  void distanceStartPoint.value;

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

watch(activeGroupId, () => {
  clearRowSelection();
});

watch(
  [addTargets, focusedCardId],
  () => {
    if (!fitCheckInitialized.value) {
      const focused = addTargets.value.find((target) => target.id === focusedCardId.value && target.ready);

      if (focused) {
        fitCheckRadioId.value = focused.id;
        fitCheckInitialized.value = true;
      }

      return;
    }

    if (
      fitCheckRadioId.value !== 'none' &&
      !addTargets.value.some((target) => target.id === fitCheckRadioId.value && target.ready)
    ) {
      fitCheckRadioId.value = 'none';
    }
  },
  { immediate: true },
);

watch(displayChannels, (rows) => {
  const visibleIds = rows.map((channel) => String(channel.id));
  const next = selectionVisibleOnly(rowSelection.value, visibleIds);
  const currentIds = Object.keys(rowSelection.value).filter((id) => rowSelection.value[id]).sort();
  const nextIds = Object.keys(next).sort();

  if (currentIds.length !== nextIds.length || currentIds.some((id, index) => id !== nextIds[index])) {
    rowSelection.value = next;
  }

  selectionAnchorId.value = anchorIdIfStillVisible(selectionAnchorId.value, visibleIds);
});

watch(
  [distanceStations, selectedStationId, landingFixtureActive],
  () => {
  const stationList = distanceStations.value;

    if (landingFixtureActive.value) {
      distanceStartId.value = LANDING_STATION_BUCKMAN_ID;
      distanceStartChosen.value = true;

      if (!sorting.value.some((entry) => entry.id === 'distance')) {
        sorting.value = [{ id: 'distance', desc: false }];
      }

      return;
    }

    const current = distanceStartId.value;
    const missingStation =
      current !== TRIP_START_NONE &&
      current !== TRIP_START_COORDINATES &&
      !stationList.some((station) => station.id === current);

    if (missingStation) {
      distanceStartChosen.value = false;
    }

    if (distanceStartChosen.value) {
      return;
    }

    distanceStartId.value = defaultDistanceStartId(stationList, {
      selectedStationId: selectedStationId.value,
      homeStationId: HOME_STATION_ID,
    });
  },
  { immediate: true },
);

watch(
  distanceStartPoint,
  (point) => {
    if (!point) {
      sorting.value = sorting.value.filter((entry) => entry.id !== 'distance');

      if (columnVisibility.value.distance !== undefined) {
        const next = { ...columnVisibility.value };
        delete next.distance;
        columnVisibility.value = next;
      }

      return;
    }

    if (!sorting.value.some((entry) => entry.id === 'distance')) {
      sorting.value = [{ id: 'distance', desc: false }];
    }
  },
  { immediate: true },
);

watch(mapRangeText, () => {
  const rangeRadiusKm = channelMapRangeRadiusKm(parseChannelMapRangeRadius(mapRangeText.value), distanceUnit.value);
  channelMapSettings.value = { ...channelMapSettings.value, rangeRadiusKm };
  writeChannelMapSettings(channelMapSettings.value);
});

watch(distanceUnit, (unit) => {
  const storedKm = channelMapSettings.value.rangeRadiusKm;

  if (storedKm === undefined) {
    return;
  }

  mapRangeText.value = formatChannelMapRangeDisplay(storedKm, unit);
});

const withinRangeAvailable = computed(() =>
  libraryRadiusFilterAvailable(distanceStartPoint.value, mapRangeRadiusKm.value),
);

watch(withinRangeAvailable, (available) => {
  if (!available) {
    withinRange.value = false;
  }
});

async function onCsvImportApply(): Promise<void> {
  try {
    await applyLibraryCsvImport();
  } catch {
    // Toast is shown by the composable.
  }
}

watch(showMap, (open) => {
  if (!open) {
    highlightedChannelId.value = undefined;
    hoveredChannelId.value = undefined;
  }
});

function onMapHighlight(channelId: string): void {
  highlightedChannelId.value = channelId;

  nextTick(() => {
    const row = document.querySelector(`[data-channel-row-id="${CSS.escape(channelId)}"]`);
    row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

function onChannelRowHover(_event: Event, row: TableRow<DisplaySavedChannel> | null): void {
  hoveredChannelId.value = row ? String(row.original.id) : undefined;
}

function clearRowSelection(): void {
  rowSelection.value = {};
  selectionAnchorId.value = undefined;
}

function openEmptyGroup(): void {
  groupNameMode.value = 'empty';
  groupNameOpen.value = true;
}

function openGroupFromSelection(): void {
  if (selectedCount.value === 0) {
    return;
  }

  groupNameMode.value = 'selection';
  groupNameOpen.value = true;
}

function openTripGroup(): void {
  groupNameMode.value = 'trip';
  groupNameOpen.value = true;
}

function openRenameGroup(): void {
  if (!activeGroup.value) {
    return;
  }

  groupNameMode.value = 'rename';
  groupNameOpen.value = true;
}

async function confirmGroupName(name: string): Promise<void> {
  isSavingGroup.value = true;
  const mode = groupNameMode.value;
  let importRoute = false;

  try {
    if (mode === 'rename' && activeGroup.value) {
      await renameGroup(activeGroup.value.id, name);
    } else if (mode === 'trip') {
      await createGroup(name, [], 'trip');
      importRoute = true;
    } else {
      const channelIds = mode === 'selection' ? selectedLibraryChannels.value.map((channel) => channel.id) : [];
      await createGroup(name, channelIds);
      clearRowSelection();
    }

    groupNameOpen.value = false;
  } catch {
    // Toast is shown by the composable.
  } finally {
    isSavingGroup.value = false;
  }

  if (importRoute) {
    await run(IMPORT_EXPORT_IDS.importChannelsCsv, {});
  }
}

async function confirmRemoveGroup(): Promise<void> {
  if (!activeGroup.value) {
    return;
  }

  isRemovingGroup.value = true;

  try {
    await removeGroup(activeGroup.value.id);
    removeGroupOpen.value = false;
  } catch {
    // Toast is shown by the composable.
  } finally {
    isRemovingGroup.value = false;
  }
}

async function confirmDeleteChannels(): Promise<void> {
  const ids = selectedLibraryChannels.value.map((channel) => channel.id);

  if (ids.length === 0) {
    return;
  }

  isDeletingChannels.value = true;

  try {
    await removeChannels(ids);
    clearRowSelection();
    deleteChannelsOpen.value = false;
  } catch {
    // Toast is shown by the composable.
  } finally {
    isDeletingChannels.value = false;
  }
}

function openCreate(): void {
  editingChannel.value = undefined;
  editorOpen.value = true;
}

function runChannelCreateAction(action: ChannelLibraryCreateAction): void {
  channelCreateAction.value = action;

  switch (action) {
    case 'add-channel':
      openCreate();
      break;
    case 'empty-group':
      openEmptyGroup();
      break;
    case 'trip-group':
      openTripGroup();
      break;
  }
}

function openEdit(channel: SavedChannel): void {
  editingChannel.value = channel;
  editorOpen.value = true;
}

function visibleChannelIds(): string[] {
  const rows = table.value?.tableApi.getRowModel?.().rows;

  if (rows) {
    return rows.map((row) => row.id);
  }

  return displayChannels.value.map((channel) => String(channel.id));
}

function commitChannelSelection(channelId: string, modifiers: MacSelectionModifiers): void {
  const next = applyMacRowSelection(
    visibleChannelIds(),
    {
      selected: rowSelection.value,
      anchorId: selectionAnchorId.value,
    },
    channelId,
    modifiers,
  );

  rowSelection.value = next.selected;
  selectionAnchorId.value = next.anchorId;
}

function onChannelTableMouseDown(event: MouseEvent): void {
  if (!event.shiftKey) {
    return;
  }

  const target = event.target;

  if (target instanceof Element && target.closest('button, input, a, textarea, label, [role="checkbox"]')) {
    return;
  }

  event.preventDefault();
}

function onChannelCheckboxClick(event: Event, channelId: string): void {
  event.stopPropagation();

  if (event instanceof MouseEvent && event.shiftKey) {
    ignoreNextCheckboxToggle = true;
    commitChannelSelection(channelId, {
      shiftKey: true,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
    });
    queueMicrotask(() => {
      ignoreNextCheckboxToggle = false;
    });
    return;
  }

  selectionAnchorId.value = channelId;
}

function onChannelCheckboxUpdate(row: TableRow<DisplaySavedChannel>, value: boolean | 'indeterminate'): void {
  if (ignoreNextCheckboxToggle) {
    ignoreNextCheckboxToggle = false;
    return;
  }

  row.toggleSelected(value === true);
}

function onSelectChannel(event: Event, row: TableRow<DisplaySavedChannel>): void {
  const target = event.target;

  if (target instanceof Element && target.closest('button, input, [role="checkbox"]')) {
    return;
  }

  const channelId = String(row.original.id);

  if (event instanceof MouseEvent && (event.shiftKey || event.metaKey || event.ctrlKey)) {
    commitChannelSelection(channelId, {
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
    });
    return;
  }

  selectionAnchorId.value = channelId;

  if (isPredefinedChannelId(row.original.id)) {
    return;
  }

  if (showMap.value) {
    highlightedChannelId.value = channelId;
  }

  openEdit(row.original);
}

function requestAddToRadio(): void {
  if (!canAddToRadio.value) {
    return;
  }

  addToRadioOpen.value = true;
}

function licenseForAddTarget(targetId: string) {
  const radio = radios.value.find((candidate) => candidate.id === targetId);
  return assessmentFor(choiceForRadio(radio));
}

async function confirmAddToRadio(payload: { sessionId: string; mode: 'all' | 'valid-only' }): Promise<void> {
  const target = addTargets.value.find((candidate) => candidate.id === payload.sessionId);

  if (!target?.ready) {
    return;
  }

  const license = licenseForAddTarget(target.id);
  const rows = addToRadioValidationRows(
    selectedLibraryChannels.value,
    target.freeSlotNumbers,
    {
      bands: target.bands,
      memoryMap: target.settingsMemoryMap,
      channelSchema: target.channelSchema,
    },
    license,
  );
  const accepted = payload.mode === 'all' ? rows : addToRadioRowsWithoutErrors(rows);
  const assignment = programLibraryChannelsIntoSlots(
    accepted.map((row) => row.channel),
    accepted.map((row) => row.slotNumber),
    target.settingsMemoryMap,
  );

  isAddingToRadio.value = true;

  try {
    const added = await run(addToRadio.id, {
      programmedChannels: assignment.programmed,
      sessionId: target.id,
    });

    if ((added.count ?? 0) > 0) {
      clearRowSelection();
      addToRadioOpen.value = false;
    }
  } finally {
    isAddingToRadio.value = false;
  }
}

async function onSave(payload: {
  channel: RadioChannel;
  notes?: string;
  kind?: SavedChannel['kind'];
  use?: RepeaterUse;
  onAir?: boolean;
  callsign?: string;
  allstarNode?: string;
  echolinkNode?: string;
  irlpNode?: string;
  wiresNode?: string;
  allstar?: boolean;
  echolink?: boolean;
  irlp?: boolean;
  wires?: boolean;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
  landmark?: string;
  modes?: string;
  id?: SavedChannel['id'];
}): Promise<void> {
  try {
    const kind = payload.kind ?? editingChannel.value?.kind ?? 'channel';

    if (payload.id) {
      await updateChannel({
        id: payload.id,
        name: payload.channel.name,
        kind,
        transmitFrequency: payload.channel.transmitFrequency,
        receiveFrequency: payload.channel.receiveFrequency,
        transmitTone: payload.channel.transmitTone,
        receiveTone: payload.channel.receiveTone,
        notes: payload.notes,
        use: kind === 'repeater' ? payload.use : undefined,
        onAir: kind === 'repeater' ? payload.onAir : undefined,
        callsign: kind === 'repeater' ? payload.callsign : undefined,
        latitude: editingChannel.value?.latitude,
        longitude: editingChannel.value?.longitude,
        sourceKey: editingChannel.value?.sourceKey,
        sourceFormat: editingChannel.value?.sourceFormat,
        lastUpdate: editingChannel.value?.lastUpdate,
        city: kind === 'repeater' ? payload.city : undefined,
        county: kind === 'repeater' ? payload.county : undefined,
        state: kind === 'repeater' ? payload.state : undefined,
        country: kind === 'repeater' ? payload.country : undefined,
        landmark: kind === 'repeater' ? payload.landmark : undefined,
        modes: kind === 'repeater' ? payload.modes : undefined,
        allstar: kind === 'repeater' ? payload.allstar : undefined,
        echolink: kind === 'repeater' ? payload.echolink : undefined,
        irlp: kind === 'repeater' ? payload.irlp : undefined,
        wires: kind === 'repeater' ? payload.wires : undefined,
        allstarNode: kind === 'repeater' ? payload.allstarNode : undefined,
        echolinkNode: kind === 'repeater' ? payload.echolinkNode : undefined,
        irlpNode: kind === 'repeater' ? payload.irlpNode : undefined,
        wiresNode: kind === 'repeater' ? payload.wiresNode : undefined,
        createdAt: editingChannel.value?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
      });
    } else {
      await createChannel(payload.channel, payload.notes, kind, {
        use: payload.use,
        onAir: payload.onAir,
        callsign: payload.callsign,
        allstar: payload.allstar,
        echolink: payload.echolink,
        irlp: payload.irlp,
        wires: payload.wires,
        allstarNode: payload.allstarNode,
        echolinkNode: payload.echolinkNode,
        irlpNode: payload.irlpNode,
        wiresNode: payload.wiresNode,
        city: payload.city,
        county: payload.county,
        state: payload.state,
        country: payload.country,
        landmark: payload.landmark,
        modes: payload.modes,
      });
    }

    editorOpen.value = false;
  } catch {
    // Toast is shown by the composable.
  }
}

function toLibraryPrintRow(channel: SavedChannel): ChannelPrintLibraryRow {
  const distanceKm = tripDistanceKm(channel, distanceStartPoint.value);

  return {
    ...channel,
    band: bandNameForFrequency(channel.transmitFrequency),
    distanceLabel: formatTripDistance(distanceKm, distanceUnit.value),
  };
}

function libraryPrintSelection() {
  const visible = displayChannels.value.map((channel) => toLibraryPrintRow(channel));
  const selected = selectedLibraryChannels.value.map((channel) => toLibraryPrintRow(channel));

  return resolvePrintRows({
    selected,
    visible,
    id: (row) => String(row.id),
  });
}

function buildLibraryPrintContext() {
  const resolved = libraryPrintSelection();
  const groupLabel = activeGroup.value?.name ?? 'All';
  const defaultCallSign = amateurIdentity.value.callSign;

  return {
    surface: 'library' as const,
    title: 'Print channels',
    subtitle: printScopeSummary(resolved.rows.length, resolved.scope),
    rowCount: resolved.rows.length,
    callSignOptions: amateurCallSignOptions.value,
    defaultCallSign,
    buildDocument: (options: {
      layout: 'full' | 'wallet';
      matchVisibleColumns: boolean;
      callSign?: string;
    }) => {
      const rows = libraryPrintSelection().rows;

      if (emptyPrintReason(rows.length)) {
        return undefined;
      }

      return buildLibraryPrintDocument({
        layout: options.layout,
        groupLabel,
        callSign: options.callSign,
        printedOn: formatDate(new Date()),
        rows,
        columnVisibility: columnVisibility.value,
        includeDistance: Boolean(distanceStartPoint.value),
        matchVisibleColumns: options.matchVisibleColumns,
      });
    },
  };
}

function libraryPrintProvider() {
  return buildLibraryPrintContext();
}

function openLibraryPrintDialog(): void {
  const context = buildLibraryPrintContext();

  if (emptyPrintReason(context.rowCount)) {
    return;
  }

  openPrintDialog(context);
}

const landingChannelsReady = computed(() => {
  if (!landingFixtureActive.value || isLoading.value || !onboardingSettled.value) {
    return false;
  }

  const labels = displayChannels.value.flatMap((channel) => linkedNodeBadges(channel).map((badge) => badge.label));
  const hasAllStar = labels.some((label) => label === 'AllStar' || label.startsWith('AllStar '));
  const hasEchoLink = labels.some((label) => label === 'EchoLink' || label.startsWith('EchoLink '));
  const hasWires = labels.some((label) => label === 'WIRES' || label.startsWith('WIRES '));

  const buckman = displayChannels.value.find(
    (channel) => channel.callsign === 'W5KA' && Math.abs(channel.receiveFrequency - 146_940_000) < 1000,
  );

  return (
    hasAllStar &&
    hasEchoLink &&
    hasWires &&
    buckman?.distanceLabel === '0.0 mi' &&
    Boolean(distanceStartPoint.value)
  );
});

useLandingReady(() => 'channels', () => landingChannelsReady.value);

onMounted(() => {
  window.addEventListener('keydown', onGlobalSearchShortcut);
  void refresh();

  if (addToRadioFixtureActive.value) {
    void seedAddToRadioDevFixture();
  }

  registerLibraryProvider(libraryPrintProvider);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalSearchShortcut);
  unregisterLibraryProvider(libraryPrintProvider);
});

function beginPackImport(pack: ChannelPackDocument, options?: { groupName?: string; sourceUrl?: string }): void {
  pendingPack.value = pack;
  packImportGroupName.value = options?.groupName ?? pack.name;
  packImportSourceUrl.value = options?.sourceUrl;
  packPreviewOpen.value = true;
}

function onPackUrlFetched(payload: { pack: ChannelPackDocument; requestedUrl: string }): void {
  beginPackImport(payload.pack, { sourceUrl: payload.requestedUrl });
}

function onPackUpdatePreview(payload: {
  pack: ChannelPackDocument;
  requestedUrl: string;
  adoptDeclaredSource: boolean;
  packIdMismatch: boolean;
}): void {
  if (payload.packIdMismatch) {
    beginPackImport(payload.pack, { sourceUrl: payload.requestedUrl });
    return;
  }

  const declared = payload.pack.source?.trim();
  const sourceUrl =
    payload.adoptDeclaredSource && isHttpsSourceUrl(declared) ? declared : payload.requestedUrl;

  beginPackImport(payload.pack, {
    groupName: activeGroup.value?.name ?? payload.pack.name,
    sourceUrl,
  });
}

async function onChannelImportExportSelect(id: string): Promise<void> {
  if (id === IMPORT_EXPORT_IDS.exportChannelsPack) {
    importExportOpen.value = false;
    packExportOpen.value = true;
    return;
  }

  if (id === IMPORT_EXPORT_IDS.importChannelsPackUrl) {
    importExportOpen.value = false;
    packUrlOpen.value = true;
    return;
  }

  importExportPendingId.value = id;

  try {
    if (id === IMPORT_EXPORT_IDS.importChannelsPack) {
      const result = await run(id, {});
      importExportOpen.value = false;

      if (result.channelPack) {
        beginPackImport(result.channelPack);
      }

      return;
    }

    const isExport =
      id === IMPORT_EXPORT_IDS.exportChannelsCsv || id === IMPORT_EXPORT_IDS.exportChannelsChirpCsv;
    await run(id, isExport ? { savedChannels: exportScopeChannels.value } : {});
    importExportOpen.value = false;
  } catch {
    // Toast is shown by the composable.
  } finally {
    importExportPendingId.value = undefined;
  }
}

async function onPackExportSave(payload: {
  metadata: ChannelPackMetadata;
  includeRepeaterBook: boolean;
}): Promise<void> {
  if (!activeGroup.value || activeGroup.value.builtin) {
    return;
  }

  packExportSaving.value = true;

  try {
    await exportChannelPack({
      groupId: activeGroup.value.id,
      metadata: payload.metadata,
      includeRepeaterBook: payload.includeRepeaterBook,
      channels: packExportChannels.value,
    });
    packExportOpen.value = false;
  } catch {
    // Toast is shown by the composable.
  } finally {
    packExportSaving.value = false;
  }
}

async function onPackImportApply(): Promise<void> {
  if (!pendingPack.value || packImportPreview.value?.resolution.action === 'blocked') {
    return;
  }

  packApplying.value = true;

  try {
    await applyChannelPackImport(pendingPack.value, packImportGroupName.value, {
      sourceUrl: packImportSourceUrl.value,
    });
    packPreviewOpen.value = false;
    pendingPack.value = null;
    packImportSourceUrl.value = undefined;
  } catch {
    // Toast is shown by the composable.
  } finally {
    packApplying.value = false;
  }
}
</script>

<template>
  <AppPage
    page="channels"
    body="fill"
    :subtitle="channelsPageSubtitle"
    :help="CHANNELS_PAGE_HELP"
    :scrolled="scrolled"
  >
    <template #secondary="{ compact }">
      <UButton
        icon="i-lucide-arrow-left-right"
        color="neutral"
        variant="outline"
        size="md"
        :label="compact ? undefined : 'Import / Export'"
        aria-label="Import or export channel library files"
        :loading="Boolean(importExportPendingId)"
        @click="importExportOpen = true"
      />
    </template>
    <template #primary>
      <UFieldGroup size="md" role="group" aria-label="Create channel or group">
        <UTooltip :text="channelCreatePrimaryTooltip">
          <UButton
            :icon="channelCreatePrimaryIcon"
            color="primary"
            size="md"
            :label="channelCreatePrimaryLabel"
            :disabled="channelCreatePrimaryDisabled"
            @click="runChannelCreateAction(channelCreateAction)"
          />
        </UTooltip>
        <UDropdownMenu :items="channelCreateMenuItems" :content="{ align: 'end' }">
          <UButton
            color="primary"
            size="md"
            square
            icon="i-lucide-chevron-down"
            aria-label="Choose create action"
            :ui="{ base: 'border-s border-white/20' }"
          />
        </UDropdownMenu>
      </UFieldGroup>
    </template>

    <div class="flex h-full min-h-0 flex-col gap-3">
      <div class="border-b border-default">
        <ContentToolbar background="canvas" data-test="channels-group-toolbar">
          <ChannelGroupTabs
            v-model:active-id="activeGroupId"
            appearance="toolbar"
            :groups="groups"
            :counts="groupTabCounts"
          />
          <template #end>
            <div
              v-if="canCheckActivePackUpdates || canEditActiveGroup"
              class="flex shrink-0 items-center gap-1.5"
              data-test="channels-group-actions"
            >
              <UTooltip
                v-if="canCheckActivePackUpdates"
                text="Download the pack from this group’s source URL and compare versions"
              >
                <UButton
                  icon="i-lucide-refresh-cw"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  label="Check for updates"
                  @click="packUpdateOpen = true"
                />
              </UTooltip>
              <UTooltip v-if="canEditActiveGroup" text="Rename this group">
                <UButton
                  icon="i-lucide-folder-pen"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  label="Rename"
                  @click="openRenameGroup"
                />
              </UTooltip>
              <UDropdownMenu v-if="canEditActiveGroup" :items="groupOverflowMenuItems" :content="{ align: 'end' }">
                <UButton
                  icon="i-lucide-ellipsis"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  square
                  aria-label="Group actions"
                />
              </UDropdownMenu>
            </div>
          </template>
        </ContentToolbar>
      </div>

    <div class="flex flex-col gap-2 px-4" data-test="channels-library-toolbar">
      <div
        class="v4-channels-toolbar-row flex min-h-[34px] flex-wrap items-center gap-x-3 gap-y-2"
        data-test="channels-toolbar-row-1"
      >
        <div class="relative w-full min-w-0 sm:w-72 sm:max-w-sm">
          <UInput
            ref="searchField"
            v-model="search"
            icon="i-lucide-search"
            placeholder="Search name, freq, call sign, node…"
            size="sm"
            class="w-full"
            :ui="{ base: 'pe-9', trailing: 'pe-1.5' }"
          >
            <template v-if="search.trim().length === 0" #trailing>
              <kbd
                class="pointer-events-none hidden rounded border border-default bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline"
                aria-hidden="true"
              >
                /
              </kbd>
            </template>
            <template v-else #trailing>
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                size="xs"
                square
                aria-label="Clear search"
                @click="search = ''"
              />
            </template>
          </UInput>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <span class="text-xs text-muted whitespace-nowrap">Band</span>
          <USelectMenu
            v-model="selectedBandTokens"
            :items="libraryBandFilterOptions"
            value-key="value"
            multiple
            placeholder="All bands"
            color="neutral"
            size="sm"
            class="w-36 min-w-0"
            :disabled="libraryBandFilterOptions.length === 0"
            :search-input="libraryBandFilterOptions.length > 8"
          />
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <span class="text-xs text-muted whitespace-nowrap">Check fit</span>
          <USelectMenu
            :model-value="fitCheckRadioId"
            :items="fitCheckItems"
            value-key="value"
            color="neutral"
            size="sm"
            class="w-44 min-w-0"
            :search-input="fitCheckItems.length > 8"
            @update:model-value="onFitCheckRadio($event as string | undefined)"
          />
        </div>
        <UButton
          v-if="selectedFitTarget"
          size="sm"
          color="neutral"
          :variant="fitsThisRadio ? 'soft' : 'outline'"
          :class="fitsThisRadio ? 'v4-fit-filter-active' : ''"
          :icon="fitsThisRadio ? 'i-lucide-check' : undefined"
          label="Fits only"
          :aria-pressed="fitsThisRadio"
          @click="fitsThisRadio = !fitsThisRadio"
        />
        <div class="ml-auto flex shrink-0 items-center gap-1.5">
          <UButton
            icon="i-lucide-map"
            color="neutral"
            :variant="showMap ? 'soft' : 'outline'"
            size="sm"
            label="Map"
            :aria-pressed="showMap"
            @click="showMap = !showMap"
          />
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
          <UButton
            icon="i-lucide-copy"
            color="neutral"
            variant="outline"
            size="sm"
            label="Duplicates"
            @click="openLibraryDuplicates"
          />
          <UButton
            icon="i-lucide-printer"
            color="neutral"
            variant="outline"
            size="sm"
            label="Print"
            :disabled="displayChannels.length === 0"
            @click="openLibraryPrintDialog"
          />
        </div>
      </div>

      <div
        class="v4-channels-filter-strip flex min-h-[38px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-1.5"
        data-test="channels-filter-strip"
      >
        <ChannelDistanceFrom
          v-model:start-id="distanceStartId"
          v-model:latitude-text="distanceLatitudeText"
          v-model:longitude-text="distanceLongitudeText"
          :stations="distanceStations"
          @update:start-id="distanceStartChosen = true"
        />
        <div class="flex shrink-0 items-center gap-1.5">
          <span class="text-xs text-muted whitespace-nowrap">Range</span>
          <UInput
            v-model="mapRangeText"
            placeholder="Off"
            size="sm"
            class="w-20"
            inputmode="decimal"
            :aria-label="distanceUnit === 'km' ? 'Range in kilometers' : 'Range in miles'"
            :ui="{ trailing: 'pe-1.5' }"
          >
            <template #trailing>
              <span class="text-xs text-muted whitespace-nowrap select-none">
                {{ distanceUnit === 'km' ? 'km' : 'mi' }}
              </span>
            </template>
          </UInput>
        </div>
        <UButton
          v-if="withinRangeAvailable"
          size="sm"
          :color="withinRange ? 'primary' : 'neutral'"
          :variant="withinRange ? 'solid' : 'outline'"
          :icon="withinRange ? 'i-lucide-check' : undefined"
          label="Within range"
          :aria-pressed="withinRange"
          @click="withinRange = !withinRange"
        />
        <span class="h-4 w-px shrink-0 bg-default/80" aria-hidden="true" />
        <div class="flex shrink-0 items-center gap-1.5">
          <span class="text-xs text-muted whitespace-nowrap">On-air</span>
          <UToggleGroup
            v-model="onAirFilterToggle"
            attached
            size="sm"
            color="neutral"
            variant="outline"
            active-variant="subtle"
            class="v4-channels-segmented"
            :items="onAirFilterItems"
          />
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <span class="text-xs text-muted whitespace-nowrap">Linked</span>
          <UToggleGroup
            v-model="linkedFilterToggle"
            attached
            size="sm"
            color="neutral"
            variant="outline"
            active-variant="subtle"
            class="v4-channels-segmented"
            :items="linkedFilterItems"
          />
        </div>
        <div v-if="isTripGroup" class="flex shrink-0 items-center gap-1.5">
          <span class="text-xs text-muted whitespace-nowrap">Open use</span>
          <UToggleGroup
            v-model="tripOpenFilterToggle"
            attached
            size="sm"
            color="neutral"
            variant="outline"
            active-variant="subtle"
            class="v4-channels-segmented"
            :items="tripOpenFilterItems"
          />
        </div>
        <div class="ml-auto flex shrink-0 items-center gap-2">
          <span class="text-xs font-medium text-muted tabular-nums">{{ filteredCountLabel }}</span>
          <UButton
            v-if="hasActiveLibraryFilters"
            size="xs"
            color="neutral"
            variant="ghost"
            label="× Reset"
            aria-label="Reset all filters"
            @click="resetLibraryFilters"
          />
        </div>
      </div>
    </div>

    <div class="flex min-h-0 flex-1 flex-col gap-3 px-4">
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Could not load channel library"
        :description="error"
      />

      <USplitter
        :key="showMap ? 'map' : 'table'"
        orientation="vertical"
        :items="splitterItems"
        :auto-save-id="showMap ? 'ham-radio-channels' : undefined"
        class="min-h-0 w-full flex-1"
        :ui="{ handle: 'h-3' }"
      >
        <template #map>
          <ChannelMap
            class="h-full min-h-0"
            :channels="displayChannels"
            :highlighted-channel-id="highlightedChannelId"
            :hovered-channel-id="hoveredChannelId"
            :distance-start-point="distanceStartPoint"
            :range-radius-km="mapRangeRadiusKm"
            :distance-unit="distanceUnit"
            @highlight="onMapHighlight"
          />
        </template>
        <template #channels>
        <div
          ref="channelTableScroll"
          class="h-full min-h-0 w-full overflow-auto"
          @scroll.passive="onScroll"
          @mousedown="onChannelTableMouseDown"
        >
          <UTable
            ref="table"
            v-model:row-selection="rowSelection"
            v-model:sorting="sorting"
            v-model:column-visibility="columnVisibility"
            :data="displayChannels"
            :columns="columns"
            :meta="tableMeta"
            :get-row-id="(row) => String(row.id)"
            :loading="isLoading"
            :sorting-options="{ manualSorting: true, enableSortingRemoval: false }"
            sticky
            class="v4-channels-library-table max-h-full"
            :ui="{
              thead: 'v4-channels-library-thead bg-elevated border-b border-default',
              th: 'v4-channels-library-th bg-elevated border-b border-default',
              td: 'py-1.5',
              empty: 'py-8 text-center text-sm text-muted',
            }"
            @select="onSelectChannel"
            @hover="onChannelRowHover"
          >
        <template #empty>
          <div
            v-if="!isLoading && displayChannels.length === 0 && showFilteredEmpty"
            class="flex flex-col items-center gap-3 py-8"
          >
            <p class="text-sm text-muted">No channels match your active filters</p>
            <UButton color="primary" variant="soft" label="Reset all filters" @click="resetLibraryFilters" />
          </div>
          <div
            v-else-if="!isLoading && displayChannels.length === 0"
            class="flex flex-col items-center gap-3 py-8"
          >
            <p class="text-sm text-muted">{{ emptyMessage }}</p>
            <div class="flex flex-wrap items-center justify-center gap-2">
              <UButton
                icon="i-lucide-plus"
                color="primary"
                label="Add channel"
                :disabled="channelCreatePrimaryDisabled"
                @click="runChannelCreateAction('add-channel')"
              />
              <UButton
                color="neutral"
                variant="outline"
                label="Import CSV / Pack"
                @click="importExportOpen = true"
              />
            </div>
          </div>
        </template>
        <template #receive-cell="{ row }">
          <span class="font-semibold text-highlighted">{{ formatFrequencyMHz(row.original.receiveFrequency) }}</span>
        </template>
        <template #use-cell="{ row }">
          <UBadge
            v-if="row.original.kind === 'repeater' && row.original.use"
            :color="row.original.use === 'open' ? 'success' : 'error'"
            variant="subtle"
            size="xs"
            class="v4-channel-table-badge"
            :label="row.original.use === 'open' ? 'Open' : 'Closed'"
          />
        </template>
        <template #onAir-cell="{ row }">
          <span
            v-if="row.original.kind === 'repeater' && row.original.onAir !== undefined"
            class="inline-flex items-center gap-1.5 text-[13px]"
          >
            <span
              class="size-2 shrink-0 rounded-full border"
              :class="
                row.original.onAir
                  ? 'border-success bg-success'
                  : 'border-muted bg-transparent'
              "
              aria-hidden="true"
            />
            <span>{{ row.original.onAir ? 'On-air' : 'Off-air' }}</span>
          </span>
        </template>
        <template #distance-header="{ column }">
          <span class="inline-flex items-center justify-end gap-0.5">
            <button
              type="button"
              class="inline-flex items-center gap-0.5 text-xs font-semibold text-highlighted"
              @click="column.toggleSorting(column.getIsSorted() === 'asc')"
            >
              Dist
              <UIcon
                :name="column.getIsSorted() === 'desc' ? 'i-lucide-chevron-down' : 'i-lucide-chevron-up'"
                class="size-3.5 text-muted"
              />
            </button>
            <UTooltip
              text="Straight-line distance. Rows without coordinates show — and stay last when this column is sorted."
            >
              <UButton
                icon="i-lucide-circle-help"
                color="neutral"
                variant="ghost"
                size="xs"
                square
                class="text-muted"
                aria-label="Distance column help"
              />
            </UTooltip>
          </span>
        </template>
        <template #name-cell="{ row }">
          <div class="flex min-w-0 items-center gap-1.5">
            <UIcon
              v-if="row.original.kind === 'repeater'"
              name="i-lucide-radio-tower"
              class="size-5 shrink-0 text-muted"
              title="Repeater"
              aria-label="Repeater"
            />
            <UIcon
              v-else
              name="i-lucide-audio-waveform"
              class="size-5 shrink-0 text-muted"
              title="Simplex"
              aria-label="Simplex"
            />
            <span class="truncate">{{ row.original.name || '—' }}</span>
          </div>
        </template>
        <template #fit-cell="{ row }">
          <ChannelFitBadge :findings="row.original.fitFindings" />
        </template>
        <template #linked-cell="{ row }">
          <div v-if="linkedNodeBadges(row.original).length > 0" class="flex flex-nowrap items-center gap-1">
            <UTooltip
              v-for="badge in linkedNodeBadges(row.original)"
              :key="badge.label"
              :text="badge.text"
            >
              <UBadge
                :color="badge.color"
                variant="subtle"
                size="xs"
                class="v4-channel-table-badge shrink-0"
                :label="badge.label"
                :ui="{ label: 'whitespace-nowrap' }"
              />
            </UTooltip>
          </div>
        </template>
        <template #actions-cell="{ row }">
          <div
            v-if="!isPredefinedChannelId(row.original.id)"
            class="v4-channel-row-actions flex items-center justify-end gap-0.5"
            @click.stop
          >
            <UButton
              icon="i-lucide-pencil"
              color="neutral"
              variant="ghost"
              size="xs"
              aria-label="Edit saved channel"
              @click="openEdit(row.original)"
            />
            <UDropdownMenu :items="rowActionMenuItems(row.original)" :content="{ align: 'end' }">
              <UButton
                icon="i-lucide-ellipsis"
                color="neutral"
                variant="ghost"
                size="xs"
                square
                aria-label="More actions"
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
    </div>

    <div
      v-if="hasBulkSelection"
      role="region"
      aria-live="polite"
      aria-label="Bulk channel actions"
      class="v4-channels-bulk-bar pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
    >
      <div
        class="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-full border border-default bg-elevated px-4 py-2 shadow-lg"
      >
        <span class="text-sm font-medium text-highlighted tabular-nums">{{ selectedCountLabel }}</span>
        <span class="hidden h-4 w-px bg-default sm:inline" aria-hidden="true" />
        <UTooltip :text="addToRadioTooltip">
          <UButton
            :icon="addToRadio.icon"
            color="primary"
            variant="solid"
            size="sm"
            :label="addToRadio.label"
            :disabled="!canAddToRadio || isAddingToRadio"
            :loading="isAddingToRadio"
            @click="requestAddToRadio"
          />
        </UTooltip>
        <UTooltip :text="newGroupTooltip">
          <UButton
            v-if="!builtinGroup"
            icon="i-lucide-folder-plus"
            color="neutral"
            variant="outline"
            size="sm"
            label="New group"
            @click="openGroupFromSelection"
          />
        </UTooltip>
        <UTooltip :text="deleteChannelsTooltip">
          <UButton
            v-if="!builtinGroup"
            icon="i-lucide-trash-2"
            color="error"
            variant="outline"
            size="sm"
            label="Delete"
            :disabled="isDeletingChannels"
            @click="deleteChannelsOpen = true"
          />
        </UTooltip>
        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="sm"
          square
          aria-label="Clear selection"
          @click="clearRowSelection"
        />
      </div>
    </div>

    <SavedChannelEditor v-model:open="editorOpen" :channel="editingChannel" @save="onSave" />
    <ChannelGroupNameDialog
      v-model:open="groupNameOpen"
      :title="groupNameTitle"
      :description="groupNameDescription"
      :confirm-label="groupNameConfirmLabel"
      :existing-names="groupNameExisting"
      :initial-name="groupNameInitial"
      :placeholder="groupNamePlaceholder"
      :pending="isSavingGroup"
      @confirm="confirmGroupName"
    />
    <ChannelDuplicatesSlideover
      v-model:open="duplicatesOpen"
      :selected-ids="duplicateSelectedIds"
      @update:selected-ids="duplicateSelectedIds = $event"
      title="Find duplicates"
      :description="`Scanning ${activeGroup?.name ?? 'this group'} for matching RX/TX frequencies and tones.`"
      :groups="duplicateSlideoverGroups"
      @remove="duplicateRemoveOpen = true"
    />
    <UModal
      v-model:open="duplicateRemoveOpen"
      title="Remove duplicates"
      :description="duplicateRemoveDescription"
      :ui="{ footer: 'justify-end' }"
    >
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton
          color="error"
          label="Remove selected"
          :loading="isRemovingDuplicates"
          @click="confirmDuplicateRemoval"
        />
      </template>
    </UModal>
    <UModal
      v-model:open="deleteSingleOpen"
      title="Delete channel"
      :description="deleteSingleChannel ? `Delete “${deleteSingleChannel.name || 'Unnamed channel'}”? This cannot be undone.` : ''"
      :ui="{ footer: 'justify-end' }"
    >
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton color="error" label="Delete" @click="confirmDeleteSingleChannel" />
      </template>
    </UModal>
    <UModal
      v-model:open="deleteChannelsOpen"
      :title="selectedCount === 1 ? 'Delete channel' : 'Delete channels'"
      :description="deleteChannelsDescription"
      :ui="{ footer: 'justify-end' }"
    >
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton color="error" label="Delete" :loading="isDeletingChannels" @click="confirmDeleteChannels" />
      </template>
    </UModal>
    <UModal
      v-model:open="removeGroupOpen"
      title="Remove group"
      :description="removeGroupDescription"
      :ui="{ footer: 'justify-end' }"
    >
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton color="error" label="Remove group" :loading="isRemovingGroup" @click="confirmRemoveGroup" />
      </template>
    </UModal>
    <AddToRadioDialog
      v-model:open="addToRadioOpen"
      :channels="selectedLibraryChannels"
      :targets="addTargets"
      :preferred-id="focusedCardId"
      :pending="isAddingToRadio"
      :license-for-target="licenseForAddTarget"
      @confirm="confirmAddToRadio"
    />
    <ChannelImportExportDialog
      v-model:open="importExportOpen"
      :context="channelImportExportContext"
      :export-scope-summary="exportScopeSummary"
      :pending-id="importExportPendingId"
      @select="onChannelImportExportSelect"
    />
    <ChannelPackExportDialog
      v-if="packExportMetadata"
      v-model:open="packExportOpen"
      :group-name="activeGroup?.name ?? ''"
      :channel-count="packExportChannels.length"
      :channels="packExportChannels"
      :initial="packExportMetadata"
      :saving="packExportSaving"
      @save="onPackExportSave"
    />
    <ChannelPackUrlDialog
      v-model:open="packUrlOpen"
      :initial-url="channelPackUrlFixtureActive ? CHANNEL_PACK_FIXTURE_URL : undefined"
      @fetched="onPackUrlFetched"
    />
    <ChannelPackUpdateDialog
      v-if="activeGroup && !activeGroup.builtin"
      v-model:open="packUpdateOpen"
      :group="activeGroup"
      @preview="onPackUpdatePreview"
    />
    <ChannelPackPreviewDialog
      v-if="pendingPack && packImportPreview"
      v-model:open="packPreviewOpen"
      v-model:group-name="packImportGroupName"
      :pack="packImportPreview.pack"
      :plan="packImportPreview.plan"
      :resolution="packImportPreview.resolution"
      :applying="packApplying"
      :source-url-notice="packImportSourceUrlNotice"
      @apply="onPackImportApply"
    />
    <ChannelCsvMappingDialog
      v-if="pendingCsvText"
      v-model:open="csvMappingOpen"
      :text="pendingCsvText"
      :file-name="pendingCsvFileName"
      @confirm="confirmCsvColumnMapping"
    />
    <ChannelCsvPreviewDialog
      v-if="pendingCsvPreview"
      v-model:open="csvPreviewOpen"
      :plan="pendingCsvPreview.plan"
      :skipped="pendingCsvPreview.parsed.issues.length"
      :issues="pendingCsvPreview.parsed.issues"
      :valid-count="pendingCsvPreview.parsed.channels.length"
      :source-label="pendingCsvPreview.sourceLabel"
      :applying="csvImportApplying"
      @apply="onCsvImportApply"
      @map-columns="remapLibraryCsvImport"
    />
    </div>
  </AppPage>
</template>
