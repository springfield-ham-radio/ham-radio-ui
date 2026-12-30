<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import type { TableColumn, TableRow } from '@nuxt/ui';
import type { Frequency, RadioChannel, RadioProgrammedChannel, RadioSettingValue, RadioTone } from '@springfield/ham-radio-api';
import type { SavedChannel } from '~/utils/saved-channels-db';
import {
  collectChannelMemoryMapUiFields,
  formatMemoryMapFieldValue,
  type RadioMemoryMapUiField,
} from '@springfield/ham-radio-utils';
import { h, resolveComponent } from 'vue';
import { channelRowsFromProgram, type ChannelRow } from '~/composables/useRadio';
import {
  radioCardIdKey,
  radioChannelFilterActiveKey,
  radioChannelTableRootKey,
} from '~/composables/radio-card-context';
import { useChannelDropPaneFeedback } from '~/composables/useChannelDropPaneFeedback';
import { useChannelDropIndicatorLayout } from '~/composables/useChannelDropIndicatorLayout';
import { syncChannelRowSlotAttributes } from '~/utils/channel-drag';
import { workspaceUsesHorizontalColumnScroll } from '~/utils/radio-board-workspace';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { useImportExportRunner } from '~/importExport/runner';
import { extraChannelTableFields } from '~/utils/channel-table';
import { applyMacRowSelection, pruneRowSelection, type MacSelectionModifiers } from '~/utils/mac-row-selection';
import { writeToRadioTooltip } from '~/utils/cat-memory-transfer';
import { driverWriteSupport } from '~/utils/driver-write-capability';
import {
  channelCapacity,
  channelSlotsAfterLastOccupied,
  moveProgrammedChannels,
  nextAvailableChannelNumber,
  programLibraryChannelsIntoSlots,
} from '~/utils/channel-edit';
import { matchesRadioMemorySearch } from '~/utils/radio-memory-search';
import { memoryMapChannelDisplayLabel } from '~/utils/ham-radio-utils-shim';
import {
  applyZoneFilterToRows,
  parseZoneFilterValue,
  programmedChannelNumbers,
  ZONE_FILTER_ALL,
  zoneFilterNarrowsTable,
  zoneFilterSelectItems,
  type ZoneFilterValue,
} from '~/utils/radio-zone-filter';
import { copyTargetsExcludingCard, portableChannelsFromMemory } from '~/utils/radio-channel-copy';
import { isSpecialChannelIndex } from '@springfield/ham-radio-utils';
import {
  hasMemoryMapSpecialChannels,
  isRegularChannelIndex,
  specialChannelRows,
} from '~/utils/channel-specials';
import {
  addToRadioRowsWithoutErrors,
  addToRadioValidationRows,
  channelSchemaFromSettingsSchema,
  type ChannelValidationRadio,
} from '~/utils/channel-validation';
import { useRadioWorkspaceChannelDrag } from '~/composables/useRadioWorkspaceChannelDrag';
import { useChannelDragState } from '~/composables/useChannelDrag';
import { serialDebugPacketsWhenActive } from '~/utils/serial-debug-packets';
import { privilegeValue } from '~/utils/license-people';
import {
  buildRadioPrintDocument,
  emptyPrintReason,
  printScopeSummary,
  resolvePrintRows,
  type ChannelPrintRadioRow,
} from '~/utils/channel-print';
import { bandNameForFrequency } from '~/utils/transmit-privileges';
import {
  channelDuplicateKey,
  defaultRadioDuplicateRemovalSlots,
  findRadioDuplicateGroups,
  type RadioDuplicateEntry,
} from '~/utils/channel-duplicates';
import type { DuplicateSlideoverEntry } from '~/components/ChannelDuplicatesSlideover.vue';
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import {
  healLegacyWorkspaceActiveTab,
  isLandingWorkspaceDeepLink,
  LEGACY_HEX_WORKSPACE_TAB,
  nextWorkspaceActiveTabForVisibleItems,
  normalizeWorkspaceQueryTab,
  radioWorkspaceTabs,
} from '~/utils/radio-workspace-tabs';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { openCardDebugCatKey } from '~/composables/radio-card-debug-view';
import { useRadioWorkspaceTab } from '~/composables/useRadioWorkspaceTab';
import { useRadioWorkspaceChannelFilter } from '~/composables/useRadioWorkspaceChannelFilter';
import { cardDebugSubTabs } from '~/utils/debug-sub-tabs';
import { healRadioTabModel } from '~/utils/radio-tab-header';
import {
  diffPendingRadioState,
  emptyPendingRadioDiff,
  pendingChangeCount,
  summarizePendingChanges,
  type PendingChannelDiff,
} from '~/utils/radio-pending-diff';
import { memoryFileDisplayName } from '~/utils/radio-memory-file';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { runtimePlatform } from '~/utils/runtime-platform';
import {
  channelFilterActive as isChannelFilterActive,
  channelFilterSummary as formatChannelFilterSummary,
  channelTableEmptyMessage,
  filterChannelTableRows,
  memoryRedoTooltipText,
  memoryUndoTooltipText,
  shouldResetWarningsOnlyFilter,
} from '~/utils/radio-workspace-channels-toolbar';

const UCheckbox = resolveComponent('UCheckbox');

const injectedCardId = inject(radioCardIdKey);
const { setRadioWorkspaceTab, radioWorkspaceTabFor } = useRadioWorkspaceTab();
const { setChannelFilterActiveForCard, channelFilterActiveForCard } = useRadioWorkspaceChannelFilter();
const { focusedCardId, arrangement, visibleCount, cards } = useRadioBoard();
const landingHeroOpenEditorChannel = useState<number | undefined>(
  'landing-hero-open-editor-channel',
  () => undefined,
);
const landingHeroEditorReady = useState('landing-hero-editor-ready', () => false);
const { openPrintDialog, registerRadioProvider, unregisterRadioProvider } = useChannelPrint();
const { formatDate } = useTimeFormat();

const {
  channels,
  configurations,
  memory,
  memoryFilePath,
  program,
  settingsMemoryMap,
  activeRadioId,
  serialLog,
  updateSettings,
  updateChannel,
  addChannel,
  addChannels,
  commitProgramChannels,
  programChannelsForCard,
  addTargets,
  transferInFlightForCard,
  reorderChannels,
  moveChannel,
  moveChannels,
  removeChannels,
  saveSerialLog,
  savedRadio,
  cardRadio,
  isLoading,
  catalogLoaded,
  canUndoMemory,
  canRedoMemory,
  memoryUndoLabel,
  memoryRedoLabel,
  undoMemoryEdit,
  redoMemoryEdit,
  comparisonBaseline,
  comparisonSource,
  menuCaptureActive,
  firmwareWarnReadOnly,
  firmwareWarnReadOnlyMessage,
} = useRadio();
const { radioById } = useSavedRadios();
const {
  privilegeGroups,
  privilegeChoices,
  choiceForRadio,
  amateurCallSignOptions,
  identityFor,
  setRadioPrivilege,
  assessmentFor,
  getTransmitPrivilegeWarning,
} = useOperatorLicense();
const { entry, run } = useImportExportRunner();
const openMemory = entry(IMPORT_EXPORT_IDS.openMemory);
const saveMemory = entry(IMPORT_EXPORT_IDS.saveMemory);
const readFromRadio = entry(IMPORT_EXPORT_IDS.readFromRadio);
const writeToRadio = entry(IMPORT_EXPORT_IDS.writeToRadio);
const addFromLibrary = entry(IMPORT_EXPORT_IDS.addFromLibrary);
const saveToLibrary = entry(IMPORT_EXPORT_IDS.saveToLibrary);

interface DisplayChannelRow extends ChannelRow {
  privilegeWarning?: ReturnType<typeof getTransmitPrivilegeWarning>;
  band: string;
  /** Formatted memory-map channel extras keyed by field id. */
  extras: Record<string, string>;
  pendingKind?: PendingChannelDiff['kind'];
  changedColumnIds: string[];
  /** Filled in the baseline and empty in the editor. Shown so a clear or move-out stays visible. */
  baselineOnly: boolean;
  zoneLabel?: string;
  memorySlotLabel?: string;
}

const PLAIN_CHANNEL_COLUMNS = new Set(['drag', 'select', 'privilege', 'pending', 'actions', 'zone', 'memorySlot']);

const channelDisplayOffset = computed(
  () => settingsMemoryMap.value?.channelBindings?.displayNumberOffset ?? 0,
);

function formatChannelSlotDisplay(index: number): string {
  return memoryMapChannelDisplayLabel(settingsMemoryMap.value, index);
}

function parseDisplaySlotInput(text: string): number | undefined {
  const trimmed = text.trim();

  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);

  if (!Number.isInteger(parsed)) {
    return undefined;
  }

  return parsed - channelDisplayOffset.value;
}

function modelSupportsCat(model: string | undefined): boolean {
  if (!model) {
    return false;
  }

  const config = configurations.value.find((item) => String(item.id.model) === model);
  return config ? radioSupportsLiveCat(config) : false;
}

const supportsCat = computed(() => modelSupportsCat(cardRadio.value?.model));
const menuCaptureBlocksCard = computed(() => menuCaptureActive(injectedCardId?.value));
const supportsAprs = computed(() => {
  const radio = cardRadio.value;

  if (!radio) {
    return false;
  }

  const config = configurations.value.find((item) => String(item.id.model) === radio.model);

  return aprsReceiveProfile({ config, model: radio.model, name: radio.name }) !== undefined;
});
const { disconnect: disconnectAprs } = useAprs();
const packet = usePacket();
const anyOpenCardSupportsCat = computed(() =>
  cards.value.some((card) => modelSupportsCat(radioById(card.savedRadioId)?.model ?? card.guest?.model)),
);

const { panels: developerPanels } = useDeveloperPanels();

const cardDebugToolbarTabs = computed(() =>
  cardDebugSubTabs({
    supportsCat: supportsCat.value,
    supportsAprs: supportsAprs.value,
  }),
);

const items = computed<TabsItem[]>(() =>
  radioWorkspaceTabs({
    supportsCat: supportsCat.value,
    supportsAprs: supportsAprs.value,
    panels: {
      radioDriver: developerPanels.value.radioDriver,
      radioDebug: developerPanels.value.radioDebug,
    },
  }),
);

const route = useRoute();
const router = useRouter();

const activeTab = shallowRef('channels');
const cardDebugPill = ref('serial');

if (
  import.meta.dev
  && (route.query.fixture === 'packet' || (landingFixtureEnabled(import.meta.dev, route.query.fixture) && route.query.tab === 'packet'))
) {
  activeTab.value = 'packet';
} else if (
  import.meta.dev
  && landingFixtureEnabled(import.meta.dev, route.query.fixture)
  && route.query.tab === 'aprs'
) {
  activeTab.value = 'aprs';
} else if (
  import.meta.dev
  && landingFixtureEnabled(import.meta.dev, route.query.fixture)
  && route.query.tab === 'cat'
) {
  activeTab.value = 'cat';
} else if (injectedCardId?.value) {
  const savedTab = radioWorkspaceTabFor(injectedCardId.value);

  if (savedTab) {
    const healedTab = healLegacyWorkspaceActiveTab(savedTab, {
      radioDebug: developerPanels.value.radioDebug,
    });
    activeTab.value = healedTab.tab;

    if (healedTab.debugPill) {
      cardDebugPill.value = healedTab.debugPill;
    }

    if (healedTab.tab !== savedTab) {
      setRadioWorkspaceTab(injectedCardId.value, healedTab.tab);
    }
  }
}

watch(
  activeTab,
  (tab) => {
    if (injectedCardId?.value) {
      setRadioWorkspaceTab(injectedCardId.value, tab);
    }
  },
  { immediate: true },
);

watch(
  cardDebugToolbarTabs,
  () => {
    const healed = healRadioTabModel(cardDebugPill.value, cardDebugToolbarTabs.value);

    if (healed !== undefined && healed !== cardDebugPill.value) {
      cardDebugPill.value = healed;
    }
  },
  { immediate: true, deep: true },
);

function openCardDebugCatView(): void {
  activeTab.value = 'debug';
  cardDebugPill.value = 'cat';
}

provide(openCardDebugCatKey, openCardDebugCatView);

watch(
  () => items.value.map((item) => item.value),
  (visible) => {
    const current = activeTab.value;
    const landingDeepLink = isLandingWorkspaceDeepLink(
      landingFixtureEnabled(import.meta.dev, route.query.fixture),
      route.path,
      route.query.tab,
      current,
    );
    const next = nextWorkspaceActiveTabForVisibleItems(visible, current, {
      legacyHexTab: LEGACY_HEX_WORKSPACE_TAB,
      keepCurrentWhileLandingDeepLink: landingDeepLink,
    });

    if (next === 'debug' && current === LEGACY_HEX_WORKSPACE_TAB) {
      cardDebugPill.value = LEGACY_HEX_WORKSPACE_TAB;
    }

    activeTab.value = next;
  },
);

function catalogResolved(): boolean {
  return !isLoading.value && (catalogLoaded.value || configurations.value.length > 0);
}

function replaceCatQuery(showCat: boolean): void {
  if (route.path !== '/') {
    return;
  }

  const query = { ...route.query };

  if (showCat) {
    if (query.tab === 'cat') {
      return;
    }

    query.tab = 'cat';
  } else if (query.tab === 'cat') {
    delete query.tab;
  } else {
    return;
  }

  void router.replace({ path: '/', query });
}

watch(activeTab, (tab) => {
  const cardId = injectedCardId?.value;

  if (cardId) {
    setRadioWorkspaceTab(cardId, tab);
  }

  if (!supportsCat.value) {
    return;
  }

  replaceCatQuery(tab === 'cat');
});

watch(
  () => [supportsCat.value, supportsAprs.value, route.query.tab, route.query.fixture] as const,
  ([supported, , tab]) => {
    if (
      route.path === '/' &&
      supportsAprs.value &&
      (tab === 'aprs' ||
        route.query.fixture === 'aprs-host-trace' ||
        route.query.fixture === 'aprs-map' ||
        route.query.fixture === 'aprs-tnc-badge') &&
      activeTab.value !== 'aprs'
    ) {
      activeTab.value = 'aprs';
    }

    if (route.path === '/' && supportsAprs.value && tab === 'packet' && activeTab.value !== 'packet') {
      activeTab.value = 'packet';
    }

    if (import.meta.dev && route.query.fixture === 'driver-codec' && tab === 'driver' && activeTab.value !== 'driver') {
      activeTab.value = 'driver';
    }

    if (
      route.path === '/' &&
      landingFixtureEnabled(import.meta.dev, route.query.fixture) &&
      tab === 'aprs' &&
      supportsAprs.value &&
      activeTab.value !== 'aprs'
    ) {
      activeTab.value = 'aprs';
    }

    if (!supported) {
      if (
        landingFixtureEnabled(import.meta.dev, route.query.fixture) &&
        route.path === '/' &&
        normalizeWorkspaceQueryTab(tab) === 'cat'
      ) {
        activeTab.value = 'cat';
        return;
      }

      if (activeTab.value === 'cat') {
        activeTab.value = 'channels';
      }

      if (
        route.path === '/' &&
        tab === 'cat' &&
        catalogResolved() &&
        !anyOpenCardSupportsCat.value
      ) {
        replaceCatQuery(false);
      }

      return;
    }

    if (route.path === '/' && tab === 'cat' && activeTab.value !== 'cat') {
      activeTab.value = 'cat';
    }
  },
  { immediate: true },
);

watch(isLoading, (loading) => {
  if (
    loading ||
    route.path !== '/' ||
    route.query.tab !== 'cat' ||
    !catalogResolved() ||
    anyOpenCardSupportsCat.value
  ) {
    return;
  }

  replaceCatQuery(false);
});

const channelUiFields = computed<RadioMemoryMapUiField[]>(() => {
  if (!settingsMemoryMap.value) {
    return [];
  }

  return collectChannelMemoryMapUiFields(settingsMemoryMap.value);
});

const radioPrivilege = computed(() => choiceForRadio(savedRadio.value));
const privilegeAssessment = computed(() => assessmentFor(radioPrivilege.value));
const selectedPrivilegeValue = computed(() => (radioPrivilege.value ? privilegeValue(radioPrivilege.value) : undefined));

const privilegeSelection = computed({
  get: () => selectedPrivilegeValue.value,
  set: (value: string | undefined) => {
    if (!savedRadio.value || !value) {
      return;
    }

    setRadioPrivilege(savedRadio.value.id, value);
  },
});

const pendingDiff = computed(() => {
  const baseline = comparisonBaseline.value;
  const current = program.value;

  if (!baseline || !current || comparisonSource.value === 'editor') {
    return emptyPendingRadioDiff();
  }

  return diffPendingRadioState(baseline, current, settingsMemoryMap.value);
});
const pendingBySlot = computed(() => {
  const marks = new Map<number, PendingChannelDiff>();

  for (const mark of pendingDiff.value.channels) {
    marks.set(mark.channelNumber, mark);
  }

  return marks;
});
const pendingChangeTotal = computed(() => pendingChangeCount(pendingDiff.value));
const pendingChangeSummary = computed(() => {
  const source = comparisonSource.value;

  if (source === 'editor') {
    return '';
  }

  return summarizePendingChanges(pendingDiff.value, source);
});
/**
 * The shared indicator measures the active tab once and can stay under APRS
 * after Packet becomes active. The active trigger draws the underline instead.
 */
const memoryFileLabel = computed(() => {
  const path = memoryFilePath.value;

  if (!path) {
    return undefined;
  }

  return memoryFileDisplayName(path);
});

const workspaceTabUi = {
  list: 'v4-workspace-bar w-full shrink-0 items-center gap-0.5 border-b border-default px-2',
  trigger:
    "v4-workspace-tab grow-0 px-3 data-[state=inactive]:text-[var(--v4-muted)] data-[state=active]:text-[var(--v4-accent-tab)] data-[state=active]:after:pointer-events-none data-[state=active]:after:absolute data-[state=active]:after:inset-x-0 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:rounded-full data-[state=active]:after:bg-[var(--v4-accent-tab)] data-[state=active]:after:content-['']",
  leadingIcon: 'text-current',
  indicator: 'hidden',
  content: 'flex min-h-0 flex-1 flex-col overflow-hidden focus-visible:outline-none px-4',
};

const workspaceTabs = computed<TabsItem[]>(() => {
  const settingsChanges = pendingDiff.value.settingsPaths.length;

  if (settingsChanges === 0) {
    return items.value;
  }

  return items.value.map((item) => {
    if (item.value !== 'settings') {
      return item;
    }

    return { ...item, badge: settingsChanges };
  });
});

function toDisplayChannel(
  channel: ChannelRow,
  pending?: PendingChannelDiff,
  baselineOnly = false,
): DisplayChannelRow {
  const extras: Record<string, string> = {};

  for (const field of channelUiFields.value) {
    const raw = channel.settings?.[field.fieldId] as RadioSettingValue | undefined;
    extras[field.fieldId] = formatMemoryMapFieldValue(raw, field);
  }

  return {
    ...channel,
    ...(channelDisplayOffset.value > 0
      ? { slotLabel: formatChannelSlotDisplay(channel.channelNumber) }
      : {}),
    privilegeWarning: baselineOnly
      ? undefined
      : getTransmitPrivilegeWarning(channel.transmitFrequencyHz, radioPrivilege.value),
    band: bandNameForFrequency(channel.transmitFrequencyHz),
    extras,
    pendingKind: pending?.kind,
    changedColumnIds: pending?.changedColumnIds ?? [],
    baselineOnly,
  };
}

const displayChannels = computed<DisplayChannelRow[]>(() => {
  return channels.value
    .filter((channel) => isRegularChannelIndex(settingsMemoryMap.value, channel.channelNumber))
    .map((channel) => toDisplayChannel(channel, pendingBySlot.value.get(channel.channelNumber)));
});

const specialDisplayChannels = computed<DisplayChannelRow[]>(() => {
  return specialChannelRows(settingsMemoryMap.value, program.value).map((channel) =>
    toDisplayChannel(channel, pendingBySlot.value.get(channel.channelNumber)),
  );
});

const showSpecialChannelsSection = computed(() => hasMemoryMapSpecialChannels(settingsMemoryMap.value));

const tableChannels = computed<DisplayChannelRow[]>(() => {
  const rows = displayChannels.value.map((row) => ({ ...row, baselineOnly: false }));
  const seen = new Set(rows.map((row) => row.channelNumber));
  const baseline = comparisonBaseline.value;

  if (baseline) {
    for (const mark of pendingDiff.value.channels) {
      if (seen.has(mark.channelNumber)) {
        continue;
      }

      const [row] = channelRowsFromProgram({
        channels: baseline.channels.filter((channel) => channel.channelNumber === mark.channelNumber),
        settings: {},
      });

      if (!row) {
        continue;
      }

      rows.push(toDisplayChannel(row, mark, true));
    }
  }

  return rows
    .filter((row) => isRegularChannelIndex(settingsMemoryMap.value, row.channelNumber))
    .sort((left, right) => left.channelNumber - right.channelNumber);
});

const tableSlotKey = computed(() =>
  tableChannels.value
    .map((row) => `${row.channelNumber}:${row.pendingKind ?? ''}:${row.baselineOnly ? 'b' : 'l'}`)
    .join(','),
);

const channelSearch = shallowRef('');
const zoneFilterByCardId = useState<Record<string, ZoneFilterValue>>('radio-channels-zone-filter', () => ({}));
const warningsOnlyByCardId = useState<Record<string, boolean>>('radio-channels-warnings-only', () => ({}));
const activeCardIdForUi = computed(() => injectedCardId?.value ?? focusedCardId.value ?? '');
const channelZoneFilter = computed<ZoneFilterValue>({
  get: () => {
    const id = activeCardIdForUi.value;

    return id ? (zoneFilterByCardId.value[id] ?? ZONE_FILTER_ALL) : ZONE_FILTER_ALL;
  },
  set: (value: ZoneFilterValue) => {
    const id = activeCardIdForUi.value;

    if (!id) {
      return;
    }

    zoneFilterByCardId.value = { ...zoneFilterByCardId.value, [id]: value };
  },
});

watch(memory, () => {
  const id = activeCardIdForUi.value;

  if (id && zoneFilterByCardId.value[id] && zoneFilterByCardId.value[id] !== ZONE_FILTER_ALL) {
    zoneFilterByCardId.value = { ...zoneFilterByCardId.value, [id]: ZONE_FILTER_ALL };
  }
});

const showZoneFilterUi = computed(() => (program.value?.zones?.length ?? 0) > 0);
const zoneFilterItems = computed(() =>
  zoneFilterSelectItems(program.value?.zones ?? [], programmedChannelNumbers(program.value)),
);
const zoneTableFilterActive = computed(() =>
  showZoneFilterUi.value ? zoneFilterNarrowsTable(parseZoneFilterValue(channelZoneFilter.value)) : false,
);

const zoneScopedTableChannels = computed<DisplayChannelRow[]>(() => {
  const zones = program.value?.zones;
  const base = tableChannels.value;

  if (!zones?.length) {
    return base;
  }

  return applyZoneFilterToRows(
    base,
    parseZoneFilterValue(channelZoneFilter.value),
    zones,
    settingsMemoryMap.value,
  ).map((entry) => ({
    ...entry.row,
    slotLabel:
      entry.zonePosition !== undefined ? String(entry.zonePosition) : entry.row.slotLabel,
    zoneLabel: entry.zoneLabel,
    memorySlotLabel: entry.memorySlotLabel,
  }));
});
const warningsOnly = computed({
  get: () => {
    const id = activeCardIdForUi.value;

    return id ? (warningsOnlyByCardId.value[id] ?? false) : false;
  },
  set: (next: boolean) => {
    const id = activeCardIdForUi.value;

    if (!id) {
      return;
    }

    warningsOnlyByCardId.value = { ...warningsOnlyByCardId.value, [id]: next };
  },
});
const channelFilterActive = computed(() =>
  isChannelFilterActive(channelSearch.value, warningsOnly.value, zoneTableFilterActive.value),
);
const filteredTableChannels = computed(() =>
  filterChannelTableRows(
    zoneScopedTableChannels.value,
    channelSearch.value,
    warningsOnly.value,
    matchesRadioMemorySearch,
  ),
);
const channelSearchSummary = computed(() =>
  formatChannelFilterSummary(
    filteredTableChannels.value.length,
    zoneScopedTableChannels.value.length,
    channelFilterActive.value,
  ),
);
const channelTableEmpty = computed(() =>
  channelTableEmptyMessage(channelFilterActive.value, tableChannels.value.length, warningsOnly.value),
);
const macUi = computed(
  () => runtimePlatform() === 'macos' || (!isTauriRuntime() && navigator.platform.includes('Mac')),
);
const memoryUndoTooltip = computed(() => memoryUndoTooltipText(macUi.value, memoryUndoLabel.value));
const memoryRedoTooltip = computed(() => memoryRedoTooltipText(macUi.value, memoryRedoLabel.value));

function pendingEdgeClass(row: DisplayChannelRow): string {
  if (row.pendingKind === 'added') {
    return 'shadow-[inset_3px_0_0_0_var(--ui-success)]';
  }

  if (row.pendingKind === 'changed') {
    return 'shadow-[inset_3px_0_0_0_var(--ui-warning)]';
  }

  if (row.pendingKind === 'cleared') {
    return 'shadow-[inset_3px_0_0_0_var(--ui-error)]';
  }

  return '';
}

function pendingColumnClass(columnId: string, row: DisplayChannelRow): string {
  const classes: string[] = [];

  if (row.baselineOnly && !PLAIN_CHANNEL_COLUMNS.has(columnId)) {
    classes.push('text-muted line-through');
  }

  if (row.pendingKind === 'changed' && row.changedColumnIds.includes(columnId)) {
    classes.push('!bg-warning/25');
  }

  return classes.join(' ');
}

function pendingLabel(kind: DisplayChannelRow['pendingKind']): string {
  if (kind === 'added') {
    return 'Added';
  }

  if (kind === 'cleared') {
    return 'Cleared';
  }

  return 'Changed';
}

function pendingBadgeColor(kind: DisplayChannelRow['pendingKind']): 'success' | 'warning' | 'error' {
  if (kind === 'added') {
    return 'success';
  }

  if (kind === 'cleared') {
    return 'error';
  }

  return 'warning';
}

function pendingBadgeIcon(kind: DisplayChannelRow['pendingKind']): string {
  if (kind === 'added') {
    return 'i-lucide-plus';
  }

  if (kind === 'cleared') {
    return 'i-lucide-minus';
  }

  return 'i-lucide-pencil';
}

const globalChannelDrag = useChannelDragState();

const channelTableMeta = computed(() => ({
  class: {
    tr: (row: { original: DisplayChannelRow }) => {
      const classes = [row.original.baselineOnly ? 'channel-row-baseline' : 'channel-row-live'];
      const drag = globalChannelDrag.value;
      const cardId = activeCardIdForUi.value;

      if (
        drag?.crossPane &&
        drag.sourceCardId === cardId &&
        drag.channelNumbers.includes(row.original.channelNumber)
      ) {
        classes.push(
          drag.mode === 'move' ? 'v4-channel-drag-source-move' : 'v4-channel-drag-source-copy',
        );
      }

      return classes.join(' ');
    },
  },
}));

function canSelectChannelRow(row: { original: DisplayChannelRow }): boolean {
  return !row.original.baselineOnly;
}

const displayChannelSlotKey = computed(() =>
  displayChannels.value.map((channel) => channel.channelNumber).join(','),
);

const rowSelection = ref<Record<string, boolean>>({});
const selectionAnchorId = shallowRef<string | undefined>();
let ignoreNextCheckboxToggle = false;
const isSavingToLibrary = ref(false);

function clearRowSelection(): void {
  rowSelection.value = {};
  selectionAnchorId.value = undefined;
}

function commitMacSelection(channelNumber: number, modifiers: MacSelectionModifiers): void {
  const next = applyMacRowSelection(
    filteredTableChannels.value.filter((channel) => !channel.baselineOnly).map((channel) => String(channel.channelNumber)),
    {
      selected: rowSelection.value,
      anchorId: selectionAnchorId.value,
    },
    String(channelNumber),
    modifiers,
  );

  rowSelection.value = next.selected;
  selectionAnchorId.value = next.anchorId;
}

function onChannelCheckboxClick(event: Event, channelNumber: number): void {
  event.stopPropagation();

  if (event instanceof MouseEvent && event.shiftKey) {
    ignoreNextCheckboxToggle = true;
    commitMacSelection(channelNumber, { shiftKey: true, metaKey: event.metaKey });
    queueMicrotask(() => {
      ignoreNextCheckboxToggle = false;
    });
    return;
  }

  selectionAnchorId.value = String(channelNumber);
}

function onChannelCheckboxUpdate(row: TableRow<DisplayChannelRow>, value: boolean | 'indeterminate'): void {
  if (ignoreNextCheckboxToggle) {
    ignoreNextCheckboxToggle = false;
    return;
  }

  row.toggleSelected(value === true);
}

const selectedChannelNumbers = computed(() => {
  return Object.entries(rowSelection.value)
    .filter(([, selected]) => selected)
    .map(([key]) => Number(key))
    .filter((channelNumber) => Number.isFinite(channelNumber));
});

const selectedCount = computed(() => selectedChannelNumbers.value.length);

const columns = computed<TableColumn<DisplayChannelRow>[]>(() => {
  const zones = program.value?.zones ?? [];
  const narrowZone = zones.length > 0 && zoneFilterNarrowsTable(parseZoneFilterValue(channelZoneFilter.value));
  const showMemoryColumn = zones.length > 0 && narrowZone;
  const showZoneColumn = zones.length > 0 && !narrowZone;

  const core: TableColumn<DisplayChannelRow>[] = [
    {
      id: 'drag',
      header: '',
      meta: {
        class: {
          th: 'w-6 px-1',
          td: ({ row }) => ['w-6 px-1', pendingEdgeClass(row.original)].filter(Boolean).join(' '),
        },
      },
    },
    {
      id: 'select',
      header: ({ table }) =>
        h(UCheckbox, {
          modelValue: table.getIsSomePageRowsSelected() ? 'indeterminate' : table.getIsAllPageRowsSelected(),
          'onUpdate:modelValue': (value: boolean | 'indeterminate') => {
            table.toggleAllPageRowsSelected(!!value);
          },
          'aria-label': 'Select all channels',
          onClick: (event: Event) => {
            event.stopPropagation();
          },
        }),
      cell: ({ row }) => {
        if (row.original.baselineOnly) {
          return null;
        }

        return h(UCheckbox, {
          modelValue: row.getIsSelected(),
          'onUpdate:modelValue': (value: boolean | 'indeterminate') => {
            onChannelCheckboxUpdate(row, value);
          },
          'aria-label': `Select channel ${row.original.slotLabel ?? formatChannelSlotDisplay(row.original.channelNumber)}`,
          onClick: (event: Event) => {
            onChannelCheckboxClick(event, row.original.channelNumber);
          },
        });
      },
    },
    {
      id: 'privilege',
      header: '',
    },
    ...(pendingDiff.value.channels.length > 0
      ? [
          {
            id: 'pending',
            header: '',
            meta: {
              class: {
                th: 'w-8 px-1',
                td: 'w-8 px-1',
              },
            },
          } satisfies TableColumn<DisplayChannelRow>,
        ]
      : []),
    {
      id: 'channelNumber',
      accessorKey: 'channelNumber',
      header: '#',
      cell: ({ row }) => row.original.slotLabel ?? row.original.channelNumber,
    },
    ...(showMemoryColumn
      ? [
          {
            id: 'memorySlot',
            header: 'Memory #',
            accessorFn: (row: DisplayChannelRow) =>
              row.memorySlotLabel ?? formatChannelSlotDisplay(row.channelNumber),
          } satisfies TableColumn<DisplayChannelRow>,
        ]
      : []),
    { accessorKey: 'name', header: 'Name' },
    ...(showZoneColumn
      ? [
          {
            id: 'zone',
            header: 'Zone',
            accessorFn: (row: DisplayChannelRow) => row.zoneLabel ?? '—',
          } satisfies TableColumn<DisplayChannelRow>,
        ]
      : []),
    { id: 'bandName', accessorKey: 'band', header: 'Band' },
    { accessorKey: 'transmit', header: 'TX' },
    { accessorKey: 'receive', header: 'RX' },
    { accessorKey: 'txTone', header: 'TX Tone' },
    { accessorKey: 'rxTone', header: 'RX Tone' },
    { accessorKey: 'toneType', header: 'Type' },
  ];

  const dynamic: TableColumn<DisplayChannelRow>[] = extraChannelTableFields(channelUiFields.value).map((field) => ({
    id: field.fieldId,
    header: field.ui.label,
    accessorFn: (row) => row.extras[field.fieldId] ?? '',
  }));

  const withCellMark = (column: TableColumn<DisplayChannelRow>): TableColumn<DisplayChannelRow> => {
    const columnId = column.id ?? ('accessorKey' in column ? String(column.accessorKey) : '');

    if (!columnId || PLAIN_CHANNEL_COLUMNS.has(columnId)) {
      return column;
    }

    return {
      ...column,
      meta: {
        class: {
          td: ({ row }) => pendingColumnClass(columnId, row.original),
        },
      },
    };
  };

  return [
    ...core.map(withCellMark),
    ...dynamic.map(withCellMark),
    {
      id: 'actions',
      header: '',
    },
  ];
});

const editorOpen = ref(false);
const editingChannelNumber = ref<number | undefined>();
const createSpecialChannelNumber = ref<number | undefined>();

watch(editorOpen, (open) => {
  if (!open) {
    createSpecialChannelNumber.value = undefined;
  }
});

function syncLandingHeroEditorReady(): void {
  const channelNumber = landingHeroOpenEditorChannel.value;

  if (channelNumber === undefined) {
    landingHeroEditorReady.value = false;
    return;
  }

  landingHeroEditorReady.value =
    editorOpen.value && editingChannelNumber.value === channelNumber;
}

watch(
  [landingHeroOpenEditorChannel, program, () => route.query.fixture, () => route.query.hero],
  async () => {
    if (!import.meta.dev || route.query.fixture !== 'landing' || route.query.hero !== 'memory') {
      syncLandingHeroEditorReady();
      return;
    }

    const channelNumber = landingHeroOpenEditorChannel.value;

    if (channelNumber === undefined || !program.value) {
      syncLandingHeroEditorReady();
      return;
    }

    await nextTick();

    if (!editorOpen.value || editingChannelNumber.value !== channelNumber) {
      openChannelEditor(channelNumber);
    }

    syncLandingHeroEditorReady();
  },
  { immediate: true },
);

watch([editorOpen, editingChannelNumber], syncLandingHeroEditorReady);
const removeOpen = ref(false);
const radioDuplicatesOpen = ref(false);
const radioDuplicateRemoveOpen = ref(false);
const radioDuplicateSelectedIds = ref(new Set<string>());
const pendingRemoveNumbers = ref<number[]>([]);
const occupiedChannelNumbers = computed(() => program.value?.channels.map((channel) => channel.channelNumber) ?? []);
const radioChannelCapacity = computed(() => channelCapacity(settingsMemoryMap.value));
const nextFreeChannelNumber = computed(() =>
  nextAvailableChannelNumber(occupiedChannelNumbers.value, radioChannelCapacity.value),
);
const canAddChannel = computed(() => {
  return Boolean(program.value && memory.value && activeRadioId.value && nextFreeChannelNumber.value !== undefined);
});
const hasLoadedMemory = computed(() => Boolean(memory.value && activeRadioId.value));
const driverWrite = computed(() => {
  if (!activeRadioId.value) {
    return { supported: false } as const;
  }

  const config = configurations.value.find((item) => item.id.model === activeRadioId.value?.model);

  if (!config) {
    return { supported: false } as const;
  }

  return driverWriteSupport(config);
});
const writeSupported = computed(() => driverWrite.value.supported);
const writeMemoryReadOnly = computed(() => driverWrite.value.reason === 'read-only');
const canWriteMemory = computed(() => {
  return hasLoadedMemory.value && writeSupported.value && !firmwareWarnReadOnly.value;
});
const writeMemoryTooltip = computed(() => {
  return writeToRadioTooltip({
    hasLoadedMemory: hasLoadedMemory.value,
    writeSupported: writeSupported.value,
    readOnly: writeMemoryReadOnly.value,
    firmwareWarnReadOnly: firmwareWarnReadOnly.value,
    firmwareReadOnlyMessage: firmwareWarnReadOnlyMessage.value,
    radioName: activeRadioId.value?.name,
  });
});
const saveMemoryTooltip = computed(() => {
  return hasLoadedMemory.value ? 'Save memory file' : 'Open a memory file or read from a radio first';
});
const addChannelTooltip = computed(() => {
  if (!program.value || !memory.value) {
    return 'Open a memory file or read from a radio first';
  }

  if (nextFreeChannelNumber.value === undefined) {
    return 'All memory slots are programmed';
  }

  return 'Add a memory channel';
});
const freeSlotNumbers = computed(() =>
  channelSlotsAfterLastOccupied(occupiedChannelNumbers.value, radioChannelCapacity.value),
);
const libraryRadioName = computed(() => cardRadio.value?.name ?? activeRadioId.value?.name ?? 'this radio');
const addFromLibraryTooltip = computed(() => {
  if (!program.value || !memory.value) {
    return 'Open a memory file or read from a radio first';
  }

  if (freeSlotNumbers.value.length === 0) {
    return 'All memory slots are programmed';
  }

  return 'Add saved channels into unused memory slots';
});
const libraryAddOpen = shallowRef(false);

const editingChannel = computed(() => {
  if (editingChannelNumber.value === undefined) {
    return undefined;
  }

  return program.value?.channels.find((channel) => channel.channelNumber === editingChannelNumber.value);
});

const removeTitle = computed(() =>
  pendingRemoveNumbers.value.length === 1 ? 'Remove channel' : 'Remove channels',
);

const removeDescription = computed(() => {
  const numbers = pendingRemoveNumbers.value;

  if (numbers.length === 1) {
    const programmed = program.value?.channels.find((channel) => channel.channelNumber === numbers[0]);
    const slot = formatChannelSlotDisplay(numbers[0]!);
    const label =
      programmed && typeof programmed.radioChannel === 'object' && programmed.radioChannel.name
        ? `${slot} (${programmed.radioChannel.name})`
        : slot;
    return `Clear memory slot ${label} from the loaded image? Write to the radio to apply the change on the device.`;
  }

  return `Clear ${numbers.length} selected memory slots from the loaded image? Write to the radio to apply the change on the device.`;
});

function openChannelEditor(channelNumber: number, options?: { programEmptySpecial?: boolean }): void {
  createSpecialChannelNumber.value = undefined;

  if (options?.programEmptySpecial && isSpecialChannelIndex(settingsMemoryMap.value, channelNumber)) {
    const occupied = program.value?.channels.some((channel) => channel.channelNumber === channelNumber);

    if (!occupied) {
      createSpecialChannelNumber.value = channelNumber;
      editingChannelNumber.value = undefined;
      editorOpen.value = true;
      return;
    }
  }

  editingChannelNumber.value = channelNumber;
  editorOpen.value = true;
}

function openAddChannel(): void {
  createSpecialChannelNumber.value = undefined;
  editingChannelNumber.value = undefined;
  editorOpen.value = true;
}

function isChannelTableRow(value: unknown): value is TableRow<DisplayChannelRow> {
  return typeof value === 'object' && value !== null && 'original' in value && typeof (value as TableRow<DisplayChannelRow>).original?.channelNumber === 'number';
}

function onSelectSpecialChannel(first: unknown, second?: unknown): void {
  const row = [first, second].find(isChannelTableRow);

  if (!row || row.original.baselineOnly) {
    return;
  }

  if (row.original.isEmptySpecial) {
    openChannelEditor(row.original.channelNumber, { programEmptySpecial: true });
    return;
  }

  openChannelEditor(row.original.channelNumber);
}

function onSelectChannel(first: unknown, second?: unknown): void {
  const row = [first, second].find(isChannelTableRow);
  const event = [first, second].find((value): value is Event => value instanceof Event);
  const target = event?.target;

  if (target instanceof Element && target.closest('button, input, [role="checkbox"], .channel-drag-handle')) {
    return;
  }

  if (!row || row.original.baselineOnly) {
    return;
  }

  if (event instanceof MouseEvent && (event.shiftKey || event.metaKey)) {
    commitMacSelection(row.original.channelNumber, {
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
    });
    return;
  }

  selectionAnchorId.value = String(row.original.channelNumber);
  openChannelEditor(row.original.channelNumber);
}

async function applyChannelReorder(fromIndex: number, toIndex: number): Promise<void> {
  const mapping = await reorderChannels(fromIndex, toIndex);
  const previous = editingChannelNumber.value;

  if (previous !== undefined) {
    editingChannelNumber.value = mapping.get(previous) ?? previous;
  }
}

async function onChannelMove(toNumber: number): Promise<void> {
  const previous = editingChannelNumber.value;

  if (previous === undefined) {
    return;
  }

  const mapping = await moveChannel(previous, toNumber);
  editingChannelNumber.value = mapping.get(previous) ?? previous;
}

const channelTableRootLocal = shallowRef<HTMLElement | null>(null);
const channelTableRootFromCard = inject(radioChannelTableRootKey, null);
const channelTableRoot = channelTableRootFromCard ?? channelTableRootLocal;

const {
  dragState: channelDragState,
  onDragHandlePointerDown,
  dragFitOpen: channelDragFitOpen,
  dragFitPending: channelDragFitPending,
  pendingDragCommit,
  confirmDragFit,
  cancelDragFit,
  crossRadioMenuItems,
  rowCrossRadioMenuItems,
} = useRadioWorkspaceChannelDrag({
  cardId: () => injectedCardId?.value ?? focusedCardId.value,
  macUi: () => macUi.value,
  channelFilterActive: () => channelFilterActive.value,
  targetChannelFilterActive: (cardId) => channelFilterActiveForCard(cardId),
  targetChannelsTab: (cardId) => (radioWorkspaceTabFor(cardId) ?? 'channels') === 'channels',
  transferInFlightForCard,
  visibleRegularNumbers: () =>
    filteredTableChannels.value.filter((channel) => !channel.baselineOnly).map((channel) => channel.channelNumber),
  selectedChannelNumbers: () => selectedChannelNumbers.value,
  getTableRoot: () => channelTableRoot.value ?? null,
  horizontalColumnScroll: () => workspaceUsesHorizontalColumnScroll(arrangement.value, visibleCount.value),
  program: () => program.value?.channels,
  programForCard: programChannelsForCard,
  copyTargets: () => copyTargets.value,
  licenseForTarget: licenseForCopyTarget,
  reorderChannels,
  moveChannels,
  commitProgramChannels,
  removeChannels,
  filteredLiveRows: () => filteredTableChannels.value.filter((channel) => !channel.baselineOnly),
});

provide(radioChannelFilterActiveKey, channelFilterActive);

watch(
  () => [activeCardIdForUi.value, channelFilterActive.value] as const,
  ([cardId, filtered]) => {
    if (cardId) {
      setChannelFilterActiveForCard(cardId, filtered);
    }
  },
  { immediate: true },
);

const channelDropCopyTarget = computed(() =>
  copyTargets.value.find((target) => target.id === activeCardIdForUi.value),
);

const {
  feedback: channelDropPaneFeedback,
  showValidChrome: channelDropValidChrome,
} = useChannelDropPaneFeedback({
  cardId: () => activeCardIdForUi.value,
  channelFilterActive: () => channelFilterActive.value,
  targetChannelsTab: (cardId) => (radioWorkspaceTabFor(cardId) ?? 'channels') === 'channels',
  transferInFlightForCard,
  copyTarget: () => channelDropCopyTarget.value,
  programChannels: () => program.value?.channels ?? [],
  hasLoadedMemory: () => hasLoadedMemory.value,
});

const { layout: channelDropIndicatorLayout } = useChannelDropIndicatorLayout(
  channelDropPaneFeedback,
  channelTableRoot,
);

const channelDropTargetActive = computed(() => channelDropValidChrome.value);

const channelDropMode = computed(() => channelDropPaneFeedback.value.mode);

watch(
  () => [filteredTableChannels.value, channelTableRoot.value, channelFilterActive.value] as const,
  () => {
    nextTick(() => {
      const root = channelTableRoot.value;

      if (!root || channelFilterActive.value) {
        return;
      }

      const tbody = root.querySelector('tbody.channel-table-tbody');

      if (!(tbody instanceof HTMLElement)) {
        return;
      }

      const numbers = filteredTableChannels.value
        .filter((channel) => !channel.baselineOnly)
        .map((channel) => channel.channelNumber);
      syncChannelRowSlotAttributes(tbody, numbers);
    });
  },
  { flush: 'post', deep: true },
);

watch(
  () =>
    filteredTableChannels.value
      .filter((channel) => !channel.baselineOnly)
      .map((channel) => String(channel.channelNumber))
      .join(','),
  (slotKey) => {
    const visibleIds = slotKey.length > 0 ? slotKey.split(',') : [];
    const pruned = pruneRowSelection(rowSelection.value, visibleIds);

    if (JSON.stringify(pruned) !== JSON.stringify(rowSelection.value)) {
      rowSelection.value = pruned;
    }
  },
);

function onChannelPatch(patch: Parameters<typeof updateChannel>[1]): void {
  if (editingChannelNumber.value === undefined) {
    return;
  }

  void updateChannel(editingChannelNumber.value, patch);
}

function onCreateChannel(programmed: RadioProgrammedChannel): void {
  void addChannel(programmed);
}

const libraryFitOpen = shallowRef(false);
const pendingLibraryAdd = shallowRef<SavedChannel[]>([]);

const loadedValidationRadio = computed<ChannelValidationRadio>(() => {
  const config = configurations.value.find((item) => item.id.model === activeRadioId.value?.model);

  return {
    bands: config?.bands,
    memoryMap: settingsMemoryMap.value,
    channelSchema: channelSchemaFromSettingsSchema(config?.settingsSchema),
  };
});

function commitLibraryAdd(sources: SavedChannel[], slotNumbers: readonly number[]): void {
  const assignment = programLibraryChannelsIntoSlots(sources, slotNumbers, settingsMemoryMap.value);
  void run(addFromLibrary.id, { programmedChannels: assignment.programmed });
}

function onAddFromLibrary(sources: SavedChannel[]): void {
  const rows = addToRadioValidationRows(
    sources,
    freeSlotNumbers.value,
    loadedValidationRadio.value,
    privilegeAssessment.value,
  );

  if (rows.length === 0 || rows.every((row) => row.findings.length === 0)) {
    commitLibraryAdd(
      sources,
      freeSlotNumbers.value,
    );
    return;
  }

  pendingLibraryAdd.value = sources;
  libraryFitOpen.value = true;
}

function confirmLibraryFit(mode: 'all' | 'valid-only'): void {
  const rows = addToRadioValidationRows(
    pendingLibraryAdd.value,
    freeSlotNumbers.value,
    loadedValidationRadio.value,
    privilegeAssessment.value,
  );
  const accepted = mode === 'all' ? rows : addToRadioRowsWithoutErrors(rows);
  libraryFitOpen.value = false;
  pendingLibraryAdd.value = [];
  commitLibraryAdd(
    accepted.map((row) => row.channel as SavedChannel),
    accepted.map((row) => row.slotNumber),
  );
}

function requestRemoveChannel(channelNumber: number): void {
  pendingRemoveNumbers.value = [channelNumber];
  removeOpen.value = true;
}

function requestRemoveSelected(): void {
  pendingRemoveNumbers.value = selectedChannelNumbers.value;
  removeOpen.value = true;
}

async function confirmRemove(): Promise<void> {
  const numbers = pendingRemoveNumbers.value;

  if (editingChannelNumber.value !== undefined && numbers.includes(editingChannelNumber.value)) {
    editorOpen.value = false;
    editingChannelNumber.value = undefined;
  }

  removeOpen.value = false;
  pendingRemoveNumbers.value = [];

  await removeChannels(numbers);
  clearRowSelection();
}

function memoryTones(channelNumber: number): { transmitTone?: RadioTone; receiveTone?: RadioTone } {
  const programmed = program.value?.channels.find((channel) => channel.channelNumber === channelNumber);

  if (!programmed || typeof programmed.radioChannel === 'string') {
    return {};
  }

  return {
    transmitTone: programmed.radioChannel.transmitTone,
    receiveTone: programmed.radioChannel.receiveTone,
  };
}

const radioDuplicateEntries = computed<RadioDuplicateEntry[]>(() =>
  displayChannels.value.map((row) => {
    const tones = memoryTones(row.channelNumber);

    return {
      key: channelDuplicateKey({
        receiveFrequency: row.receiveFrequencyHz as Frequency,
        transmitFrequency: row.transmitFrequencyHz as Frequency,
        transmitTone: tones.transmitTone,
        receiveTone: tones.receiveTone,
      }),
      channelNumber: row.channelNumber,
      name: row.name,
      receiveFrequency: row.receiveFrequencyHz as Frequency,
      transmitFrequency: row.transmitFrequencyHz as Frequency,
      transmitTone: tones.transmitTone,
      receiveTone: tones.receiveTone,
    };
  }),
);

const radioDuplicateGroups = computed(() => findRadioDuplicateGroups(radioDuplicateEntries.value));

const radioDuplicateSlideoverGroups = computed(() =>
  radioDuplicateGroups.value.map((group) => ({
    key: group.key,
    entries: group.entries.map((entry): DuplicateSlideoverEntry => {
      const row = displayChannels.value.find((candidate) => candidate.channelNumber === entry.channelNumber);

      return {
        id: String(entry.channelNumber),
        label: entry.name || `Channel ${formatChannelSlotDisplay(entry.channelNumber)}`,
        sublabel: `Slot ${formatChannelSlotDisplay(entry.channelNumber)} · RX ${row?.receive ?? ''} · TX ${row?.transmit ?? ''}`,
        removable: true,
      };
    }),
  })),
);

const radioDuplicateRemoveDescription = computed(() => {
  const count = radioDuplicateSelectedIds.value.size;
  return count === 1
    ? 'Remove 1 duplicate memory slot from the loaded image?'
    : `Remove ${count} duplicate memory slots from the loaded image?`;
});

function openRadioDuplicates(): void {
  radioDuplicateSelectedIds.value = new Set(
    radioDuplicateGroups.value
      .flatMap((group) => defaultRadioDuplicateRemovalSlots(group))
      .map((slot) => String(slot)),
  );
  radioDuplicatesOpen.value = true;
}

async function confirmRadioDuplicateRemoval(): Promise<void> {
  const numbers = [...radioDuplicateSelectedIds.value].map((id) => Number(id));

  if (numbers.length === 0) {
    return;
  }

  if (editingChannelNumber.value !== undefined && numbers.includes(editingChannelNumber.value)) {
    editorOpen.value = false;
    editingChannelNumber.value = undefined;
  }

  radioDuplicateRemoveOpen.value = false;
  radioDuplicatesOpen.value = false;
  radioDuplicateSelectedIds.value = new Set();

  await removeChannels(numbers);
}

async function saveSelectedToLibrary(): Promise<void> {
  const portableChannels = portableChannelsFromMemory(program.value?.channels ?? [], selectedChannelNumbers.value);

  if (portableChannels.length === 0) {
    return;
  }

  isSavingToLibrary.value = true;

  try {
    await run(saveToLibrary.id, { channels: portableChannels });
    clearRowSelection();
  } catch {
    // Toast is shown by useSavedChannels.
  } finally {
    isSavingToLibrary.value = false;
  }
}

const currentCardId = computed(() => injectedCardId?.value ?? focusedCardId.value);
const copyTargets = computed(() => copyTargetsExcludingCard(addTargets.value, currentCardId.value));

const channelDragFitChannels = computed(() => {
  const pending = pendingDragCommit.value;

  if (!pending) {
    return [];
  }

  return portableChannelsFromMemory(program.value?.channels ?? [], pending.sourceNumbers);
});

const channelDragFitTarget = computed(() =>
  copyTargets.value.find((target) => target.id === pendingDragCommit.value?.targetCardId),
);

const channelDragFitSlots = computed(() => pendingDragCommit.value?.plan.targetSlots ?? []);

const channelDragFitRadio = computed<ChannelValidationRadio>(() => ({
  bands: channelDragFitTarget.value?.bands,
  memoryMap: channelDragFitTarget.value?.settingsMemoryMap,
  channelSchema: channelDragFitTarget.value?.channelSchema,
}));

const channelDragFitLicense = computed(() =>
  channelDragFitTarget.value ? licenseForCopyTarget(channelDragFitTarget.value.id) : privilegeAssessment.value,
);
const canCopyToAnotherRadio = computed(
  () => selectedCount.value > 0 && copyTargets.value.some((target) => target.ready),
);
const copyToAnotherRadioTooltip = computed(() => {
  if (!copyTargets.value.some((target) => target.ready)) {
    return 'Open and read another radio first';
  }

  return 'Copy selected channels to another open radio';
});
const copyToRadioOpen = shallowRef(false);
const copyToRadioPending = shallowRef(false);
const pendingCopyChannels = shallowRef<RadioChannel[]>([]);

function licenseForCopyTarget(targetId: string) {
  return assessmentFor(choiceForRadio(radioById(targetId)));
}

function requestCopyToAnotherRadio(): void {
  if (!canCopyToAnotherRadio.value) {
    return;
  }

  pendingCopyChannels.value = portableChannelsFromMemory(
    program.value?.channels ?? [],
    selectedChannelNumbers.value,
  );

  if (pendingCopyChannels.value.length === 0) {
    return;
  }

  copyToRadioOpen.value = true;
}

async function confirmCopyToRadio(payload: { sessionId: string; mode: 'all' | 'valid-only' }): Promise<void> {
  const target = copyTargets.value.find((candidate) => candidate.id === payload.sessionId);

  if (!target?.ready) {
    return;
  }

  const license = licenseForCopyTarget(target.id);
  const rows = addToRadioValidationRows(
    pendingCopyChannels.value,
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

  copyToRadioPending.value = true;

  try {
    const added = await addChannels(assignment.programmed, target.id);

    if (added > 0) {
      copyToRadioOpen.value = false;
      pendingCopyChannels.value = [];
    }
  } finally {
    copyToRadioPending.value = false;
  }
}

const moveToSlotOpen = shallowRef(false);
const moveTargetSlotText = shallowRef('0');
const selectedMoveNumbers = computed(() =>
  [...selectedChannelNumbers.value].sort((left, right) => left - right),
);
const moveTargetSlot = computed(() => parseDisplaySlotInput(String(moveTargetSlotText.value ?? '')));
const movePreview = computed(() => {
  if (moveTargetSlot.value === undefined || selectedMoveNumbers.value.length === 0 || !program.value) {
    return undefined;
  }

  return moveProgrammedChannels(
    program.value.channels,
    selectedMoveNumbers.value,
    moveTargetSlot.value,
    radioChannelCapacity.value,
    hasMemoryMapSpecialChannels(settingsMemoryMap.value) ? 'specials-boundary' : 'default',
  );
});
const movePreviewText = computed(() => {
  const preview = movePreview.value;
  const target = moveTargetSlot.value;
  const count = selectedMoveNumbers.value.length;

  const maxIndex = Math.max(radioChannelCapacity.value - 1, 0);

  if (target === undefined || target < 0) {
    return `Enter a slot from ${formatChannelSlotDisplay(0)} to ${formatChannelSlotDisplay(maxIndex)}.`;
  }

  if (!preview) {
    return '';
  }

  if (preview.refused) {
    return preview.refused;
  }

  if (target >= radioChannelCapacity.value) {
    return `Enter a slot from ${formatChannelSlotDisplay(0)} to ${formatChannelSlotDisplay(maxIndex)}.`;
  }

  const destinations = selectedMoveNumbers.value
    .map((fromNumber) => formatChannelSlotDisplay(preview.previousToNext.get(fromNumber) ?? fromNumber))
    .join(', ');
  const shifted = [...preview.previousToNext.entries()]
    .filter(([fromNumber]) => !selectedMoveNumbers.value.includes(fromNumber))
    .map(
      ([fromNumber, nextNumber]) =>
        `${formatChannelSlotDisplay(fromNumber)}→${formatChannelSlotDisplay(nextNumber)}`,
    );

  const packed =
    count === 1
      ? `Move 1 channel to slot ${destinations}.`
      : `Pack ${count} channels into slots ${destinations}.`;

  if (shifted.length === 0) {
    return packed;
  }

  return `${packed} Shifted: ${shifted.join(', ')}.`;
});
const canConfirmMove = computed(() => {
  const target = moveTargetSlot.value;
  return target !== undefined && target >= 0 && selectedMoveNumbers.value.length > 0;
});

function requestMoveSelected(): void {
  if (selectedCount.value === 0) {
    return;
  }

  moveTargetSlotText.value = formatChannelSlotDisplay(selectedMoveNumbers.value[0] ?? 0);
  moveToSlotOpen.value = true;
}

async function confirmMoveSelected(): Promise<void> {
  if (moveTargetSlot.value === undefined) {
    return;
  }

  const fromNumbers = [...selectedMoveNumbers.value];
  const mapping = await moveChannels(fromNumbers, moveTargetSlot.value);

  if (mapping.size === 0) {
    return;
  }

  const nextSelection: Record<string, boolean> = {};

  for (const fromNumber of fromNumbers) {
    const nextNumber = mapping.get(fromNumber) ?? fromNumber;
    nextSelection[String(nextNumber)] = true;
  }

  await nextTick();
  rowSelection.value = nextSelection;
  selectionAnchorId.value = String(mapping.get(fromNumbers[0]!) ?? fromNumbers[0]);

  if (editingChannelNumber.value !== undefined) {
    editingChannelNumber.value = mapping.get(editingChannelNumber.value) ?? editingChannelNumber.value;
  }

  moveToSlotOpen.value = false;
}

const outOfClassCount = computed(() => displayChannels.value.filter((channel) => channel.privilegeWarning).length);

watch(
  [outOfClassCount, selectedPrivilegeValue],
  ([outOfClassCountNow, privilegeValueNow], previous) => {
    const previousPrivilegeValue = previous?.[1];

    if (
      shouldResetWarningsOnlyFilter({
        outOfClassCount: outOfClassCountNow,
        privilegeValue: privilegeValueNow,
        previousPrivilegeValue,
      })
    ) {
      warningsOnly.value = false;
    }
  },
  { immediate: true },
);

const hexMemory = computed(() => {
  if (!memory.value || !activeRadioId.value) {
    return undefined;
  }

  return {
    radioModel: activeRadioId.value.model,
    contents: memory.value,
  };
});

const debugPackets = computed(() =>
  serialDebugPacketsWhenActive(activeTab.value === 'debug', serialLog.value?.log),
);

const debugSummary = computed(() => {
  if (!serialLog.value) {
    return 'Serial traffic from the last import or write appears here.';
  }

  const label = serialLog.value.operation === 'write' ? 'Wrote to radio' : 'Read from radio';
  const frames = serialLog.value.entryCount;
  return `${label} · ${frames} frame${frames === 1 ? '' : 's'}`;
});

const savingSerialLog = ref(false);

const radioPrintRows = computed<ChannelPrintRadioRow[]>(() =>
  displayChannels.value.map((channel) => ({
    channelNumber: channel.channelNumber,
    slotLabel: channel.slotLabel,
    name: channel.name,
    band: channel.band,
    transmit: channel.transmit,
    receive: channel.receive,
    txTone: channel.txTone,
    rxTone: channel.rxTone,
    toneType: channel.toneType,
    transmitFrequencyHz: channel.transmitFrequencyHz,
    receiveFrequencyHz: channel.receiveFrequencyHz,
    settings: channel.settings,
    extras: channel.extras,
  })),
);

function radioPrintSelection() {
  const visible = radioPrintRows.value;
  const selectedNumbers = new Set(selectedChannelNumbers.value);

  return resolvePrintRows({
    selected: visible.filter((row) => selectedNumbers.has(row.channelNumber)),
    visible,
    id: (row) => String(row.channelNumber),
  });
}

function buildRadioPrintContext() {
  const resolved = radioPrintSelection();
  const radioName = cardRadio.value?.name ?? activeRadioId.value?.name ?? 'Radio';
  const manufacturer = String(activeRadioId.value?.manufacturer ?? '');
  const model = String(activeRadioId.value?.model ?? '');
  const identity = identityFor(choiceForRadio(savedRadio.value));

  return {
    surface: 'radio' as const,
    title: 'Print channels',
    subtitle: printScopeSummary(resolved.rows.length, resolved.scope),
    rowCount: resolved.rows.length,
    callSignOptions: amateurCallSignOptions.value,
    defaultCallSign: identity.callSign,
    buildDocument: (options: {
      layout: 'full' | 'wallet';
      matchVisibleColumns: boolean;
      callSign?: string;
    }) => {
      const channels = radioPrintSelection().rows;

      if (emptyPrintReason(channels.length)) {
        return undefined;
      }

      return buildRadioPrintDocument({
        layout: options.layout,
        cardName: radioName,
        manufacturer,
        model,
        callSign: options.callSign,
        printedOn: formatDate(new Date()),
        channels,
        extraFields: channelUiFields.value.map((field) => ({
          fieldId: field.fieldId,
          label: field.ui.label,
        })),
      });
    },
  };
}

function radioPrintProvider() {
  if (route.path !== '/' || injectedCardId?.value !== focusedCardId.value) {
    return null;
  }

  return buildRadioPrintContext();
}

function openRadioPrintDialog(): void {
  const context = buildRadioPrintContext();

  if (!context || emptyPrintReason(context.rowCount)) {
    return;
  }

  openPrintDialog(context);
}

const channelsOverflowMenuItems = computed(() => [
  [
    {
      label: 'Print',
      icon: 'i-lucide-printer',
      disabled: radioPrintRows.value.length === 0,
      onSelect: () => openRadioPrintDialog(),
    },
    {
      label: 'Find duplicates',
      icon: 'i-lucide-copy',
      onSelect: () => openRadioDuplicates(),
    },
  ],
]);

const narrowAddMenuItems = computed(() => [
  [
    {
      label: addFromLibrary.label,
      icon: addFromLibrary.icon,
      disabled: !canAddChannel.value,
      onSelect: () => {
        libraryAddOpen.value = true;
      },
    },
  ],
]);

onMounted(() => {
  registerRadioProvider(radioPrintProvider);
});

onUnmounted(() => {
  unregisterRadioProvider(radioPrintProvider);
  const id = injectedCardId?.value;

  if (id) {
    void disconnectAprs(id);
    void packet.closeCard(id);
  }
});

async function onSaveSerialLog(): Promise<void> {
  savingSerialLog.value = true;

  try {
    await saveSerialLog();
  } finally {
    savingSerialLog.value = false;
  }
}
</script>

<template>
  <div class="@container v4-radio-workspace flex h-full min-h-0 min-w-0 flex-col overflow-hidden pb-4">
    <UTabs
      v-model="activeTab"
      color="primary"
      variant="link"
      :items="workspaceTabs"
      class="flex min-h-0 flex-1 flex-col overflow-hidden"
      :unmount-on-hide="false"
      :ui="workspaceTabUi"
    >
      <template #list-trailing>
        <div class="v4-workspace-memory-actions ml-auto flex shrink-0 items-center gap-2 ps-2">
          <span
            v-if="memoryFileLabel"
            class="v4-workspace-filename v4-control-8 hidden max-w-[12rem] truncate border px-2 py-1 text-xs font-semibold sm:inline-flex"
            style="border-color: var(--v4-control-border); background: var(--v4-card-bg); color: var(--v4-muted)"
            :title="memoryFileLabel"
          >
            {{ memoryFileLabel }}
          </span>
          <span
            v-if="pendingChangeTotal > 0"
            class="v4-status-warning v4-control-8 inline-flex items-center gap-1 px-2 py-1 text-xs font-bold tabular-nums"
            :title="pendingChangeSummary"
          >
            <UIcon name="i-lucide-triangle-alert" class="size-3.5" />
            {{ pendingChangeTotal }} unsaved
          </span>
          <UTooltip :text="openMemory.label">
            <UButton
              :icon="openMemory.icon"
              color="neutral"
              variant="outline"
              size="sm"
              class="v4-control-8 hidden @min-[760px]:inline-flex"
              label="Open"
              :aria-label="openMemory.label"
              @click="run(openMemory.id)"
            />
          </UTooltip>
          <UTooltip :text="openMemory.label">
            <UButton
              :icon="openMemory.icon"
              color="neutral"
              variant="outline"
              size="sm"
              class="v4-control-8 @min-[760px]:hidden"
              :aria-label="openMemory.label"
              @click="run(openMemory.id)"
            />
          </UTooltip>
          <UTooltip :text="saveMemoryTooltip">
            <span class="hidden @min-[760px]:inline-flex">
              <UButton
                :icon="saveMemory.icon"
                color="neutral"
                variant="outline"
                size="sm"
                class="v4-control-8"
                label="Save"
                :disabled="!hasLoadedMemory"
                aria-label="Save memory file"
                @click="run(saveMemory.id)"
              />
            </span>
          </UTooltip>
          <UTooltip :text="saveMemoryTooltip">
            <span class="inline-flex @min-[760px]:hidden">
              <UButton
                :icon="saveMemory.icon"
                color="neutral"
                variant="outline"
                size="sm"
                class="v4-control-8"
                :disabled="!hasLoadedMemory"
                aria-label="Save memory file"
                @click="run(saveMemory.id)"
              />
            </span>
          </UTooltip>
          <USeparator orientation="vertical" class="h-5" />
          <UButton
            :icon="readFromRadio.icon"
            color="neutral"
            variant="outline"
            size="sm"
            class="v4-control-8 v4-labeled-io"
            :disabled="menuCaptureBlocksCard"
            :label="'Read'"
            :title="menuCaptureBlocksCard ? 'Menu capture is using this radio' : readFromRadio.label"
            @click="run(readFromRadio.id)"
          />
          <UButton
            :icon="writeToRadio.icon"
            color="neutral"
            variant="outline"
            size="sm"
            class="v4-control-8 v4-labeled-io"
            :disabled="!canWriteMemory || menuCaptureBlocksCard"
            :label="'Write'"
            :title="writeMemoryTooltip"
            @click="run(writeToRadio.id)"
          />
        </div>
      </template>
      <template #channels>
        <RadioMemoryEmpty v-if="!activeRadioId" />
        <div
          v-else
          class="@container v4-channels-panel relative flex min-h-0 flex-1 flex-col overflow-hidden pt-2"
          :class="[
            channelDropTargetActive
              ? channelDropMode === 'move'
                ? 'v4-channel-drop-target-move'
                : 'v4-channel-drop-target-copy'
              : '',
          ]"
        >
          <ChannelDropPaneFeedback
            :feedback="channelDropPaneFeedback"
            :insert-line-top-px="channelDropIndicatorLayout.insertLineTopPx ?? null"
            :append-box-top-px="channelDropIndicatorLayout.appendBoxTopPx ?? null"
            :show-scrim-layer="false"
          />
          <UAlert
            v-if="firmwareWarnReadOnlyMessage"
            class="mb-2 shrink-0"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            :title="firmwareWarnReadOnlyMessage"
          />
          <div class="v4-channels-toolbar mb-2 flex shrink-0 items-center justify-between gap-2">
            <div class="flex min-w-0 flex-1 items-center gap-2">
              <UInput
                v-model="channelSearch"
                icon="i-lucide-search"
                placeholder="Search channels…"
                size="sm"
                class="min-w-0 max-w-[260px] flex-1"
              >
                <template v-if="channelSearch" #trailing>
                  <UButton
                    icon="i-lucide-x"
                    color="neutral"
                    variant="link"
                    size="xs"
                    aria-label="Clear search"
                    @click="channelSearch = ''"
                  />
                </template>
              </UInput>
              <USelect
                v-if="showZoneFilterUi"
                v-model="channelZoneFilter"
                :items="zoneFilterItems"
                value-key="value"
                class="w-52 shrink-0"
                size="sm"
              />
              <p v-if="channelSearchSummary" class="shrink-0 text-xs text-muted tabular-nums">
                {{ channelSearchSummary }}
              </p>
              <USelectMenu
                v-if="privilegeChoices > 1"
                v-model="privilegeSelection"
                :items="privilegeGroups"
                value-key="value"
                placeholder="Select a license"
                color="neutral"
                :search-input="false"
                class="w-48 shrink-0"
                size="sm"
              />
              <div class="min-w-0 flex-1 overflow-hidden">
                <p
                  v-if="privilegeAssessment.active && privilegeChoices === 1"
                  class="truncate text-xs text-muted"
                  :title="`Checking ${privilegeAssessment.label} privileges. FRS is allowed for everyone.`"
                >
                  Checking {{ privilegeAssessment.label }} privileges. FRS is allowed for everyone.
                </p>
                <p
                  v-else-if="radioPrivilege && !privilegeAssessment.active && channels.length > 0"
                  class="truncate text-xs text-muted"
                  title="Choose a license class for this grant in Preferences before privilege checks can run."
                >
                  Choose a license class for this grant in Preferences before privilege checks can run.
                </p>
                <p
                  v-else-if="privilegeChoices === 0 && channels.length > 0"
                  class="truncate text-xs text-muted"
                  title="Add a person in Preferences to flag channels. Someone with no license can still use FRS."
                >
                  Add a person in Preferences to flag channels. Someone with no license can still use FRS.
                </p>
                <p
                  v-else-if="privilegeChoices > 1 && !radioPrivilege && channels.length > 0"
                  class="truncate text-xs text-muted"
                  title="Select a license to flag channels outside that grant. FRS is allowed for everyone."
                >
                  Select a license to flag channels outside that grant. FRS is allowed for everyone.
                </p>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <UTooltip :text="memoryUndoTooltip">
                <span class="inline-flex">
                  <UButton
                    icon="i-lucide-undo-2"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    class="v4-control-8"
                    aria-label="Undo memory edit"
                    :disabled="!canUndoMemory"
                    @click="undoMemoryEdit()"
                  />
                </span>
              </UTooltip>
              <UTooltip :text="memoryRedoTooltip">
                <span class="inline-flex">
                  <UButton
                    icon="i-lucide-redo-2"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    class="v4-control-8"
                    aria-label="Redo memory edit"
                    :disabled="!canRedoMemory"
                    @click="redoMemoryEdit()"
                  />
                </span>
              </UTooltip>
              <USeparator orientation="vertical" class="h-5" />
              <div class="flex items-center gap-1.5 @max-[760px]:hidden">
                <UTooltip :text="addChannelTooltip" :disabled="canAddChannel">
                  <span class="inline-flex">
                    <UButton
                      icon="i-lucide-plus"
                      color="primary"
                      size="sm"
                      class="v4-accent-cta v4-control-8"
                      label="Add channel"
                      :disabled="!canAddChannel"
                      @click="openAddChannel"
                    />
                  </span>
                </UTooltip>
                <UTooltip :text="addFromLibraryTooltip">
                  <span class="inline-flex">
                    <UButton
                    :icon="addFromLibrary.icon"
                    color="primary"
                    variant="soft"
                    size="sm"
                    class="v4-accent-soft v4-accent-outline-cta v4-control-8"
                    label="Add from library"
                      :disabled="!canAddChannel"
                      @click="libraryAddOpen = true"
                    />
                  </span>
                </UTooltip>
              </div>
              <UFieldGroup
                size="sm"
                role="group"
                aria-label="Add channels"
                class="hidden @max-[760px]:inline-flex"
              >
                <UTooltip :text="addChannelTooltip" :disabled="canAddChannel">
                  <UButton
                    icon="i-lucide-plus"
                    color="primary"
                    size="sm"
                    class="v4-accent-cta v4-control-8"
                    label="Add"
                    :disabled="!canAddChannel"
                    @click="openAddChannel"
                  />
                </UTooltip>
                <UDropdownMenu :items="narrowAddMenuItems" :content="{ align: 'end' }">
                  <UTooltip :text="addFromLibraryTooltip">
                    <UButton
                      color="primary"
                      size="sm"
                      square
                      class="v4-accent-cta v4-control-8"
                      icon="i-lucide-chevron-down"
                      aria-label="More add actions"
                      :disabled="!canAddChannel"
                      :ui="{ base: 'border-s border-white/20' }"
                    />
                  </UTooltip>
                </UDropdownMenu>
              </UFieldGroup>
              <UDropdownMenu :items="channelsOverflowMenuItems" :content="{ align: 'end' }">
                <UButton
                  icon="i-lucide-ellipsis"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  class="v4-control-8"
                  aria-label="More channel actions"
                />
              </UDropdownMenu>
            </div>
          </div>
          <div
            v-if="privilegeAssessment.active && outOfClassCount > 0"
            role="status"
            class="v4-channel-warning-banner mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2"
          >
            <p class="flex min-w-0 items-center gap-2 text-xs text-warning">
              <UIcon name="i-lucide-triangle-alert" class="size-4 shrink-0" aria-hidden="true" />
              <span>
                {{ outOfClassCount }} channel{{ outOfClassCount === 1 ? '' : 's' }} have transmit frequencies outside
                {{ privilegeAssessment.label }} privileges.
              </span>
            </p>
            <UButton
              size="sm"
              color="neutral"
              variant="outline"
              icon="i-lucide-filter"
              class="v4-warnings-filter-toggle v4-control-8 shrink-0"
              :aria-pressed="warningsOnly"
              @click="warningsOnly = !warningsOnly"
            >
              <span class="@max-[760px]:hidden">Show only warnings</span>
              <span class="hidden tabular-nums @max-[760px]:inline">Warnings ({{ outOfClassCount }})</span>
            </UButton>
          </div>
          <div
            v-if="selectedCount > 0"
            class="v4-channel-selection-bar mb-2 flex shrink-0 flex-wrap items-center gap-2 rounded-lg border px-3 py-1.5"
          >
            <span class="text-xs font-semibold tabular-nums">{{ selectedCount }} selected</span>
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="outline"
              size="xs"
              class="v4-selection-bar-secondary v4-control-8"
              label="Clear"
              @click="clearRowSelection"
            />
            <USeparator orientation="vertical" class="h-4" />
            <UDropdownMenu
              v-if="copyTargets.length > 0"
              :items="crossRadioMenuItems('copy', selectedChannelNumbers)"
            >
              <UButton
                icon="i-lucide-copy"
                color="neutral"
                variant="outline"
                size="xs"
                class="v4-selection-bar-secondary"
                label="Copy to radio ▾"
                :disabled="selectedCount === 0"
              />
            </UDropdownMenu>
            <UDropdownMenu
              v-if="copyTargets.length > 0"
              :items="crossRadioMenuItems('move', selectedChannelNumbers)"
            >
              <UButton
                icon="i-lucide-arrow-right-left"
                color="neutral"
                variant="outline"
                size="xs"
                class="v4-selection-bar-secondary"
                label="Move to radio ▾"
                :disabled="selectedCount === 0"
              />
            </UDropdownMenu>
            <UButton
              icon="i-lucide-arrow-right-left"
              color="neutral"
              variant="outline"
              size="xs"
              class="v4-selection-bar-secondary @max-[760px]:hidden"
              label="Move to slot…"
              @click="requestMoveSelected"
            />
            <UButton
              icon="i-lucide-arrow-right-left"
              color="neutral"
              variant="outline"
              size="xs"
              class="v4-selection-bar-secondary hidden @max-[760px]:inline-flex"
              label="Move…"
              @click="requestMoveSelected"
            />
            <UTooltip :text="copyToAnotherRadioTooltip" :disabled="canCopyToAnotherRadio">
              <span class="inline-flex">
                <UButton
                  icon="i-lucide-copy"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  class="v4-selection-bar-secondary @max-[760px]:hidden"
                  label="Copy to radio…"
                  :disabled="!canCopyToAnotherRadio"
                  @click="requestCopyToAnotherRadio"
                />
              </span>
            </UTooltip>
            <UTooltip :text="copyToAnotherRadioTooltip" :disabled="canCopyToAnotherRadio">
              <span class="hidden @max-[760px]:inline-flex">
                <UButton
                  icon="i-lucide-copy"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  class="v4-selection-bar-secondary"
                  label="Copy…"
                  :disabled="!canCopyToAnotherRadio"
                  @click="requestCopyToAnotherRadio"
                />
              </span>
            </UTooltip>
            <UButton
              :icon="saveToLibrary.icon"
              color="neutral"
              variant="outline"
              size="xs"
              class="v4-selection-bar-secondary @max-[760px]:hidden"
              :label="saveToLibrary.label"
              :disabled="isSavingToLibrary"
              :loading="isSavingToLibrary"
              @click="saveSelectedToLibrary"
            />
            <UButton
              :icon="saveToLibrary.icon"
              color="neutral"
              variant="outline"
              size="xs"
              class="v4-selection-bar-secondary hidden @max-[760px]:inline-flex"
              label="Save"
              :disabled="isSavingToLibrary"
              :loading="isSavingToLibrary"
              @click="saveSelectedToLibrary"
            />
            <UButton
              icon="i-lucide-trash-2"
              color="neutral"
              variant="outline"
              size="xs"
              class="v4-remove-outline"
              label="Remove"
              @click="requestRemoveSelected"
            />
          </div>
          <div ref="channelTableRoot" class="min-h-0 flex-1 overflow-hidden">
            <UTable
              :key="tableSlotKey"
              v-model:row-selection="rowSelection"
              :data="filteredTableChannels"
              :columns="columns"
              :meta="channelTableMeta"
              :row-selection-options="{ enableRowSelection: canSelectChannelRow }"
              :get-row-id="(row) => String(row.channelNumber)"
              sticky
              class="channel-table h-full"
              :ui="{
                thead: 'bg-default',
                th: 'h-8 px-2 py-0 text-sm font-medium bg-default',
                td: 'h-7 px-2 py-0 text-xs tabular-nums align-middle',
                tbody: 'channel-table-tbody divide-y-0',
                empty: 'py-4 text-center text-xs text-muted',
              }"
              :empty="channelTableEmpty"
              @select="onSelectChannel"
            >
              <template #drag-cell="{ row }">
                <span
                  v-if="!row.original.baselineOnly && !channelFilterActive"
                  class="channel-drag-handle inline-flex text-muted"
                  aria-label="Drag to reorder channel"
                  @pointerdown="onDragHandlePointerDown($event, row.original)"
                  @click.stop
                >
                  <UIcon name="i-lucide-grip-vertical" class="pointer-events-none size-3.5" />
                </span>
              </template>
              <template #pending-cell="{ row }">
                <UTooltip v-if="row.original.pendingKind" :text="pendingLabel(row.original.pendingKind)">
                  <UBadge
                    :color="pendingBadgeColor(row.original.pendingKind)"
                    :icon="pendingBadgeIcon(row.original.pendingKind)"
                    variant="subtle"
                    size="xs"
                    :aria-label="pendingLabel(row.original.pendingKind)"
                  />
                </UTooltip>
              </template>
              <template #privilege-cell="{ row }">
                <UTooltip
                  v-if="row.original.privilegeWarning"
                  :delay-duration="200"
                  :content="{ side: 'right', align: 'center', sideOffset: 10 }"
                  :ui="{
                    content:
                      'h-auto max-w-72 flex-col items-start gap-1 bg-elevated px-3 py-2.5 text-xs text-highlighted shadow-lg ring ring-default',
                  }"
                >
                  <UIcon name="i-lucide-triangle-alert" class="size-3.5 text-warning" />
                  <template #content>
                    <p class="font-medium text-highlighted">{{ row.original.privilegeWarning.title }}</p>
                    <p class="text-toned">{{ row.original.privilegeWarning.bandLabel }}</p>
                    <p class="whitespace-normal text-pretty text-highlighted">{{ row.original.privilegeWarning.detail }}</p>
                  </template>
                </UTooltip>
              </template>
              <template #actions-cell="{ row }">
                <div v-if="!row.original.baselineOnly" class="flex items-center justify-end gap-0.5" @click.stop>
                  <UDropdownMenu
                    v-if="copyTargets.length > 0"
                    :items="rowCrossRadioMenuItems(row.original.channelNumber)"
                  >
                    <UButton
                      icon="i-lucide-more-horizontal"
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      aria-label="Channel actions"
                    />
                  </UDropdownMenu>
                  <UButton
                    icon="i-lucide-pencil"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    aria-label="Edit channel"
                    @click="openChannelEditor(row.original.channelNumber)"
                  />
                  <UButton
                    icon="i-lucide-trash-2"
                    color="error"
                    variant="ghost"
                    size="xs"
                    aria-label="Remove channel"
                    @click="requestRemoveChannel(row.original.channelNumber)"
                  />
                </div>
              </template>
            </UTable>
          </div>
          <div
            v-if="showSpecialChannelsSection"
            class="mt-4 flex min-h-0 shrink-0 flex-col overflow-hidden rounded-lg ring-1 ring-default"
          >
            <div class="flex items-center justify-between gap-2 border-b border-default bg-muted/40 px-3 py-2">
              <h3 class="text-sm font-medium">Special channels</h3>
              <p class="text-xs text-muted">Fixed slots (not draggable)</p>
            </div>
            <div class="min-h-0 max-h-72 overflow-auto">
              <UTable
                :data="specialDisplayChannels"
                :columns="columns.filter((column) => column.id !== 'drag')"
                :meta="channelTableMeta"
                :get-row-id="(row) => `special-${row.channelNumber}`"
                class="channel-table"
                :ui="{
                  thead: 'bg-default',
                  th: 'h-8 px-2 py-0 text-sm font-medium bg-default',
                  td: 'h-7 px-2 py-0 text-xs tabular-nums align-middle',
                  tbody: 'divide-y-0',
                  empty: 'py-4 text-center text-xs text-muted',
                }"
                empty="No special channel slots."
                @select="onSelectSpecialChannel"
              >
                <template #pending-cell="{ row }">
                  <UTooltip v-if="row.original.pendingKind" :text="pendingLabel(row.original.pendingKind)">
                    <UBadge
                      :color="pendingBadgeColor(row.original.pendingKind)"
                      :icon="pendingBadgeIcon(row.original.pendingKind)"
                      variant="subtle"
                      size="xs"
                      :aria-label="pendingLabel(row.original.pendingKind)"
                    />
                  </UTooltip>
                </template>
                <template #privilege-cell />
                <template #actions-cell="{ row }">
                  <div class="flex items-center justify-end gap-0.5" @click.stop>
                    <UButton
                      :icon="row.original.isEmptySpecial ? 'i-lucide-plus' : 'i-lucide-pencil'"
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      :aria-label="row.original.isEmptySpecial ? 'Program special channel' : 'Edit special channel'"
                      @click="
                        openChannelEditor(row.original.channelNumber, {
                          programEmptySpecial: row.original.isEmptySpecial,
                        })
                      "
                    />
                    <UButton
                      v-if="!row.original.isEmptySpecial"
                      icon="i-lucide-trash-2"
                      color="error"
                      variant="ghost"
                      size="xs"
                      aria-label="Clear special channel"
                      @click="requestRemoveChannel(row.original.channelNumber)"
                    />
                  </div>
                </template>
              </UTable>
            </div>
          </div>
        </div>
      </template>
      <template #cat>
        <RadioCat v-if="supportsCat && activeTab === 'cat'" :saved-radio-id="cardRadio?.id" />
      </template>
      <template #aprs>
        <RadioAprs
          v-if="supportsAprs && activeTab === 'aprs'"
          :card-id="cardRadio?.id"
          :model="cardRadio?.model"
          :radio-name="cardRadio?.name"
        />
      </template>
      <template #packet>
        <RadioPacket
          v-if="supportsAprs && activeTab === 'packet'"
          :card-id="cardRadio?.id"
          :model="cardRadio?.model"
          :radio-name="cardRadio?.name"
        />
      </template>
      <template #settings>
        <RadioMemoryEmpty v-if="!activeRadioId" />
        <div v-else class="flex min-h-0 flex-1 flex-col overflow-hidden pt-2">
          <RadioSettingsForm
            v-if="settingsMemoryMap && program"
            :memory-map="settingsMemoryMap"
            :settings="program.settings"
            :changed-paths="pendingDiff.settingsPaths"
            @update:settings="updateSettings"
          />
          <p v-else class="pt-2 text-sm text-muted">This radio has no settings to display.</p>
        </div>
      </template>
      <template #driver>
        <RadioDriver :model-id="cardRadio?.model" />
      </template>
      <template #debug>
        <div class="flex min-h-0 flex-1 flex-col overflow-hidden -mx-4 -mt-2">
          <RadioTabToolbar v-model:tab="cardDebugPill" :tabs="cardDebugToolbarTabs" />
          <div
            v-show="cardDebugPill === 'serial'"
            class="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pt-3"
          >
            <div class="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
              <p class="min-w-0 text-xs text-muted">{{ debugSummary }}</p>
              <UButton
                icon="i-lucide-file-text"
                color="neutral"
                variant="outline"
                size="sm"
                label="Save serial log"
                :disabled="!serialLog || savingSerialLog"
                :loading="savingSerialLog"
                @click="onSaveSerialLog"
              />
            </div>
            <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
              <SerialTrafficList
                :packets="debugPackets"
                empty="Read from or write to a radio to capture serial traffic."
              />
            </div>
          </div>
          <RadioCatDebugPanel
            v-show="supportsCat && cardDebugPill === 'cat'"
            :saved-radio-id="cardRadio?.id"
          />
          <AprsDebugRawLogPanel
            v-show="supportsAprs && cardDebugPill === 'aprs'"
            :card-id="injectedCardId"
          />
          <div
            v-show="cardDebugPill === 'hex'"
            class="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pt-3"
          >
            <RadioMemoryEmpty v-if="!activeRadioId" />
            <RadioHexDump v-else-if="hexMemory" :memory="hexMemory" />
            <p v-else class="pt-2 text-sm text-muted">No radio data</p>
          </div>
        </div>
      </template>
    </UTabs>
    <ChannelLibraryPicker
      v-model:open="libraryAddOpen"
      mode="add"
      :radio-name="libraryRadioName"
      :free-slot-numbers="freeSlotNumbers"
      :validation-radio="loadedValidationRadio"
      :license="privilegeAssessment"
      @add="onAddFromLibrary"
    />
    <AddToRadioDialog
      v-model:open="copyToRadioOpen"
      :channels="pendingCopyChannels"
      :targets="copyTargets"
      :pending="copyToRadioPending"
      :license-for-target="licenseForCopyTarget"
      @confirm="confirmCopyToRadio"
    />
    <ChannelFitDialog
      v-model:open="libraryFitOpen"
      :channels="pendingLibraryAdd"
      :slot-numbers="freeSlotNumbers"
      :radio="loadedValidationRadio"
      :license="privilegeAssessment"
      title="Add from library"
      @confirm="confirmLibraryFit"
    />
    <ChannelFitDialog
      v-model:open="channelDragFitOpen"
      :channels="channelDragFitChannels"
      :slot-numbers="channelDragFitSlots"
      :radio="channelDragFitRadio"
      :license="channelDragFitLicense"
      :pending="channelDragFitPending"
      clean-label="Apply"
      @confirm="confirmDragFit"
      @update:open="(open) => !open && cancelDragFit()"
    />
    <RadioChannelEditor
      v-model:open="editorOpen"
      :channel="editingChannel"
      :create-special-channel-number="createSpecialChannelNumber"
      :memory-map="settingsMemoryMap"
      :occupied-channel-numbers="occupiedChannelNumbers"
      :channel-capacity="radioChannelCapacity"
      :privilege="radioPrivilege"
      :validation-radio="loadedValidationRadio"
      :license="privilegeAssessment"
      @update:channel="onChannelPatch"
      @create="onCreateChannel"
      @move="onChannelMove"
    />
    <UModal
      v-model:open="moveToSlotOpen"
      title="Move to slot"
      description="Selected channels pack together starting at this slot. Occupied slots shift up until an empty slot absorbs the move."
      :ui="{ footer: 'justify-end' }"
    >
      <template #body>
        <div class="space-y-3">
          <UFormField
            :label="`Target slot (${formatChannelSlotDisplay(0)}–${formatChannelSlotDisplay(Math.max(radioChannelCapacity - 1, 0))})`"
          >
            <UInput
              v-model="moveTargetSlotText"
              type="number"
              :min="channelDisplayOffset"
              :max="channelDisplayOffset + Math.max(radioChannelCapacity - 1, 0)"
              size="sm"
              class="w-32"
            />
          </UFormField>
          <p class="text-sm text-muted">{{ movePreviewText }}</p>
        </div>
      </template>
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton
          color="primary"
          class="v4-accent-cta"
          label="Move"
          :disabled="!canConfirmMove"
          @click="confirmMoveSelected"
        />
      </template>
    </UModal>
    <UModal
      v-model:open="removeOpen"
      :title="removeTitle"
      :description="removeDescription"
      :ui="{ footer: 'justify-end' }"
    >
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton color="error" label="Remove" @click="confirmRemove" />
      </template>
    </UModal>
    <ChannelDuplicatesSlideover
      v-model:open="radioDuplicatesOpen"
      :selected-ids="radioDuplicateSelectedIds"
      title="Find duplicates"
      description="Scanning programmed memory slots for matching RX/TX frequencies and tones."
      :groups="radioDuplicateSlideoverGroups"
      @update:selected-ids="radioDuplicateSelectedIds = $event"
      @remove="radioDuplicateRemoveOpen = true"
    />
    <UModal
      v-model:open="radioDuplicateRemoveOpen"
      title="Remove duplicates"
      :description="radioDuplicateRemoveDescription"
      :ui="{ footer: 'justify-end' }"
    >
      <template #footer="{ close }">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton color="error" label="Remove selected" @click="confirmRadioDuplicateRemoval" />
      </template>
    </UModal>
  </div>
</template>
