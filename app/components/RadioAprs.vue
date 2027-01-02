<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { useFixedVirtualRows } from '~/composables/useFixedVirtualRows';
import { aprsPanelTabsWithCounts } from '~/utils/aprs-panels';
import { canonicalAx25Call, encodeAx25Ui, formatAx25Call } from '~/utils/aprs-ax25';
import { APRS_MAP_EXAMPLE_TEXT } from '~/utils/aprs-map-example';
import {
  APRS_STATION_DIRECT_MARKER_COLOR,
  APRS_STATION_DIGI_MARKER_COLOR,
} from '~/utils/aprs-heard';
import {
  APRS_OWN_BEACON_MARKER_COLOR,
  APRS_OWN_BEACON_RING_COLOR,
  APRS_STATION_SELECTED_COLOR,
  aprsMapCaption,
  aprsMapHelpText,
  aprsMapDetailsCall,
  aprsMapDismissSelection,
  aprsMapFeatures,
  aprsMapOwnBeaconFeature,
  aprsMapUnlocatedCount,
  resolveAprsMapOwnBeaconPosition,
} from '~/utils/aprs-map';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import { callsignError } from '~/utils/aprs-message';
import type { AprsConnectionMode } from '~/utils/aprs-connection';
import { serialEventHeadline } from '~/utils/aprs-serial-trace';
import { radioErrorReportFromMessage } from '~/utils/serial-connection-diagnosis';
import { aprsMyCallField } from '~/utils/aprs-my-call';
import { landingDevFixture } from '~/utils/landing-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { useAprsSharedStations } from '~/composables/useAprsShared';
import { useLandingReady } from '~/composables/useLandingReady';
import { readAprsStationSettings } from '~/utils/aprs-station-settings';
import { useScrolledShadow } from '~/composables/useScrolledShadow';
import { useAprsBeaconActions } from '~/composables/useAprsBeaconActions';
import {
  aprsHeardFilterCounts,
  aprsHeardStatusForRow,
  aprsHopCount,
  aprsStaleBadgeVisible,
  aprsTypeCountsForFilter,
  filterAprsStations,
  formatAprsAge,
  stationsMatchingAprsQuery,
} from '~/utils/aprs-station-filter';
import {
  aprsStationRowLine2,
  aprsStationSummaryLine,
} from '~/utils/aprs-station-row';
import type { AprsHeardFilter, AprsStationType } from '~/utils/aprs-type-filter';
import { aprsHopsLabel, aprsHopTone } from '~/utils/radio-status-pill';
import { aprsStationSearchShortcut, aprsStationSearchShortcutLabel } from '~/utils/aprs-search-shortcut';
import { macKeyboardUi } from '~/utils/runtime-platform';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { HOME_STATION_ID } from '~/utils/antenna-station';
import { createBlankStationLogQso, type StationLogQsoInput } from '~/utils/station-log-db';
import { useDistanceUnit } from '~/composables/useDistanceUnit';
import { useCallsignNames } from '~/composables/useCallsignNames';
import { aprsEntryDisplayName, type AprsStation } from '~/utils/aprs-stations';

const props = defineProps<{
  cardId?: string;
  model?: string;
  radioName?: string;
}>();

const { snapshots, watchCard, receiveText, ingestAx25Ui } = useAprs();
const host = useAprsHost();
const { requestedModes } = useAprsTncMode();
const { radioById, rememberAprsMyCall, rememberSavedRadioAprsBeacon } = useSavedRadios();
const aprsCard = inject(aprsCardConnectionKey);
const { unit: distanceUnit } = useDistanceUnit();
const { setFrequency, liveRadios } = useCat();
const { cardById } = useRadioBoard();
const { createQso } = useStationLog();
const { store: antennaStore } = useStationAntennas();
const { configurations } = useRadio();
const { choiceForRadio, identityFor } = useOperatorLicense();
const route = useRoute();
const landingFixture = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));
const examplePackets = computed(() => import.meta.dev && route.query.fixture === 'aprs-map');
const landingPackets = computed(() => landingFixture.value);
const kissFixture = computed(() => import.meta.dev && route.query.fixture === 'aprs-kiss-feed');
const tncPreview = computed(() => {
  if (!import.meta.dev || route.query.fixture !== 'aprs-tnc-badge') {
    return undefined;
  }

  return typeof route.query.tnc === 'string' ? route.query.tnc : 'confirmed';
});
const activeTab = ref('stations');
const aprsMap = useTemplateRef('aprsMap');
const selectedCall = ref<string | undefined>();
const detailsCall = ref<string | undefined>();
const stationScroller = useTemplateRef<HTMLElement>('stationScroller');
const stationSearchInput = useTemplateRef<{ inputRef?: HTMLInputElement }>('stationSearchInput');
const beaconPanel = useTemplateRef<{ openModal: () => void }>('beaconPanel');
const messagesPanel = useTemplateRef<{ openCall: (callsign: string) => void }>('messagesPanel');
const identityOpen = ref(false);
const quickMessageSending = ref(false);
const toast = useToast();
const searchShortcutLabel = computed(() => aprsStationSearchShortcutLabel(macKeyboardUi()));
const editorOpen = ref(false);
const logDefaults = ref<Partial<StationLogQsoInput>>({});
const contentPane = useTemplateRef<HTMLElement>('contentPane');
const { scrolled, onScroll } = useScrolledShadow(contentPane);

if (props.cardId) {
  watchCard(props.cardId);
  host.watchCard(props.cardId);
}

const savedRadio = computed(() => radioById(props.cardId));
const profile = computed(() => {
  const config = configurations.value.find((item) => String(item.id.model) === props.model);

  return aprsReceiveProfile({ config, model: props.model, name: props.radioName ?? savedRadio.value?.name });
});

const snapshot = computed(() => (props.cardId ? snapshots.value[props.cardId] : undefined));
const hostSnapshot = computed(() => (props.cardId ? host.snapshots.value[props.cardId] : undefined));
const isConnected = computed(() => snapshot.value?.connected === true || tncPreview.value === 'monitor');
const kissListening = computed(() =>
  hostSnapshot.value?.connected === true
  || (tncPreview.value !== undefined && tncPreview.value !== 'monitor')
  || (landingFixture.value && route.query.tab === 'aprs'),
);
const operatorCall = computed(() => identityFor(choiceForRadio(savedRadio.value)).callSign);
const mine = ref(aprsMyCallField(savedRadio.value?.aprsMyCall, operatorCall.value));
const mineError = computed(() => callsignError(mine.value));

if (props.cardId) {
  host.setIdentity(props.cardId, mine.value);
}

const offlineConnectVisible = computed(() =>
  Boolean(savedRadio.value && aprsCard && !aprsCard.sessionOpen)
  && !tncPreview.value
  && !landingFixture.value
  && !examplePackets.value
  && !kissFixture.value,
);

const landingAprsPacketsSeeded = ref(false);

function seedLandingAprsPackets(): void {
  if (!landingPackets.value || !props.cardId || landingAprsPacketsSeeded.value) {
    return;
  }

  landingAprsPacketsSeeded.value = true;
  const seededAt = Date.now();

  for (const line of landingDevFixture().aprsPacketLines) {
    receiveText(props.cardId, `${line.text}\n`, new Date(seededAt - line.ageSeconds * 1000).toISOString());
  }
  mine.value = 'N0CALL';
  host.setIdentity(props.cardId, 'N0CALL');
  host.setAckOptIn(props.cardId, true);
}

watch(
  () => props.cardId,
  () => {
    seedLandingAprsPackets();
  },
  { immediate: true },
);

const homePoint = computed(() => {
  const station = antennaStore.value.stations.find((entry) => entry.id === (savedRadio.value?.stationId ?? HOME_STATION_ID));

  if (!station || station.latitude === undefined || station.longitude === undefined) {
    return undefined;
  }

  return { latitude: station.latitude, longitude: station.longitude };
});

const beaconIntervalMinutes = computed(() => savedRadio.value?.aprsBeacon?.intervalMinutes);

function onBeaconInterval(minutes: number): void {
  if (!props.cardId || !savedRadio.value?.aprsBeacon) {
    return;
  }

  const settings = { ...savedRadio.value.aprsBeacon, intervalMinutes: minutes };
  rememberSavedRadioAprsBeacon(props.cardId, settings);

  host.setBeaconInterval(props.cardId, {
    armed: hostSnapshot.value?.beaconIntervalArmed === true,
    minutes,
    mine: mine.value,
    settings,
  });
}

function onAprsSearchKeydown(event: KeyboardEvent): void {
  // Every mounted APRS tab listens; only the visible Stations pane may take ⌘F from the browser.
  if (activeTab.value !== 'stations' || !contentPane.value || contentPane.value.offsetParent === null) {
    return;
  }

  if (aprsStationSearchShortcut(event)) {
    stationSearchInput.value?.inputRef?.focus();
  }
}

function openMessages(callsign: string): void {
  activeTab.value = 'messages';
  void nextTick(() => messagesPanel.value?.openCall(callsign));
}

async function sendQuickMessage(callsign: string, text: string): Promise<void> {
  if (!props.cardId || quickMessageSending.value) {
    return;
  }

  quickMessageSending.value = true;

  try {
    const message = await host.send(props.cardId, { mine: mine.value, to: callsign, text });

    if (!message) {
      toast.add({ title: 'Message not sent', description: 'Set My callsign first.', color: 'warning', icon: 'i-lucide-message-square' });
      identityOpen.value = true;
      return;
    }

    openMessages(message.other);
  } catch (cause) {
    toast.add({
      title: 'Message not sent',
      description: cause instanceof Error ? cause.message : String(cause),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    quickMessageSending.value = false;
  }
}

function showStationOnMap(callsign: string): void {
  activeTab.value = 'map';
  selectStation(callsign);
}

const liveCatRadio = computed(() => {
  const port = props.cardId ? cardById(props.cardId)?.catPort : undefined;

  return port ? liveRadios.value.find((entry) => entry.port === port) : undefined;
});
const tuneBlock = computed(() => {
  const radio = liveCatRadio.value;

  if (!radio) {
    return 'Connect CAT on this radio to tune.';
  }

  if (radio.status.transmitting) {
    return 'Wait until the radio stops transmitting.';
  }

  if (!radio.status.vfos.some((vfo) => vfo.band === 0)) {
    return 'This radio does not report VFO A.';
  }

  return undefined;
});

function onTuneFrequency(frequencyHz: number): void {
  const radio = liveCatRadio.value;

  if (!radio || tuneBlock.value) {
    return;
  }

  void setFrequency(radio.port, 0, frequencyHz);
}

function onLogQso(station: AprsStation): void {
  const identity = identityFor(choiceForRadio(savedRadio.value));
  const position = station.position?.value;

  logDefaults.value = createBlankStationLogQso({
    operatorCallsign: identity.callSign,
    stationCallsign: station.object?.sender ?? station.callsign,
    myGridsquare: identity.gridsquare,
    theirGridsquare: position?.grid,
    theirQth: position?.label,
  });
  editorOpen.value = true;
}

async function onSaveContact(payload: StationLogQsoInput & { id?: string }): Promise<void> {
  try {
    await createQso(payload);
    editorOpen.value = false;
  } catch {
    // Toast shown by composable.
  }
}

function requestAprsConnect(): void {
  void aprsCard?.connectAprs();
}

onMounted(() => {
  if (import.meta.client) {
    window.addEventListener('keydown', onAprsSearchKeydown);
  }

  aprsNowTimer = setInterval(() => {
    aprsNowMs.value = Date.now();
  }, 60_000);

  ageNowTimer = setInterval(() => {
    ageNowMs.value = Date.now();
  }, 1_000);

  if (examplePackets.value && props.cardId) {
    receiveText(props.cardId, `${APRS_MAP_EXAMPLE_TEXT}\n`);
  }

  seedLandingAprsPackets();

  if (!kissFixture.value || !props.cardId) {
    return;
  }

  const source = canonicalAx25Call('K5KTF-4');
  const via = canonicalAx25Call('WIDE1-1');
  const frame = source && via ? encodeAx25Ui(source, '!3031.12NI09752.74W&K5KTF TX/RX-iGate', [via]) : undefined;

  if (frame) {
    ingestAx25Ui(props.cardId, frame);
  }
});

const selectedMode = computed<AprsConnectionMode>(() => {
  const chosen = props.cardId ? requestedModes.value[props.cardId] : undefined;

  if (chosen) {
    return chosen;
  }

  return profile.value?.host ? 'host' : 'passive';
});
const activeMode = computed<AprsConnectionMode>(() => {
  if (kissListening.value) {
    return 'host';
  }

  if (isConnected.value) {
    return 'passive';
  }

  return selectedMode.value;
});
const sharedStations = useAprsSharedStations();
const stations = computed(() => sharedStations.value);
const { settings: callsignSettings, entryFor, requestVisible, updateSettings: updateCallsignSettings } = useCallsignNames();

function aprsQueryExtraHaystacks(station: AprsStation): readonly string[] {
  if (!callsignSettings.value.enabled) {
    return [];
  }

  const name = entryFor(station.callsign)?.name?.trim();

  return name ? [name] : [];
}
const aprsNowMs = ref(Date.now());
const ageNowMs = ref(Date.now());
const stationQuery = ref('');
const messageCount = ref(0);

const {
  listHiddenTypes,
  listHeard,
  listLastHeardMs,
  listTypeShown,
  listToggleType,
  listReset,
  mapHiddenTypes,
  mapHeard,
  mapLastHeardMs,
  mapTypeShown,
  mapToggleType,
  mapReset,
  typeChipItems,
} = useAprsCardFilters(toRef(props, 'cardId'));

const selectionView = ref<'stations' | 'map'>('stations');

const listSearchMatchedCount = computed(() =>
  stationsMatchingAprsQuery(stations.value, stationQuery.value, aprsQueryExtraHaystacks).length,
);

const listFilteredStations = computed(() =>
  filterAprsStations(stations.value, {
    query: stationQuery.value,
    hiddenTypes: listHiddenTypes.value,
    heard: listHeard.value,
    lastHeardMs: listLastHeardMs.value,
    nowMs: aprsNowMs.value,
    queryExtraHaystacks: aprsQueryExtraHaystacks,
  }),
);

const mapFilteredStations = computed(() =>
  filterAprsStations(stations.value, {
    query: '',
    hiddenTypes: mapHiddenTypes.value,
    heard: mapHeard.value,
    lastHeardMs: mapLastHeardMs.value,
    nowMs: aprsNowMs.value,
  }),
);

const listTypeChipCounts = computed(() => {
  const counts = aprsTypeCountsForFilter(stations.value, {
    query: stationQuery.value,
    heard: listHeard.value,
    lastHeardMs: listLastHeardMs.value,
    nowMs: aprsNowMs.value,
    queryExtraHaystacks: aprsQueryExtraHaystacks,
  });

  return Object.fromEntries(Object.entries(counts)) as Record<string, number>;
});

const mapTypeChipCounts = computed(() => {
  const counts = aprsTypeCountsForFilter(stations.value, {
    query: '',
    heard: mapHeard.value,
    lastHeardMs: mapLastHeardMs.value,
    nowMs: aprsNowMs.value,
  });

  return Object.fromEntries(Object.entries(counts)) as Record<string, number>;
});

const listHeardCounts = computed(() =>
  aprsHeardFilterCounts(stations.value, {
    query: stationQuery.value,
    hiddenTypes: listHiddenTypes.value,
    lastHeardMs: listLastHeardMs.value,
    nowMs: aprsNowMs.value,
  }),
);

const mapHeardCounts = computed(() =>
  aprsHeardFilterCounts(stations.value, {
    query: '',
    hiddenTypes: mapHiddenTypes.value,
    lastHeardMs: mapLastHeardMs.value,
    nowMs: aprsNowMs.value,
  }),
);

function heardSegmentItems(counts: Record<AprsHeardFilter, number>) {
  return [
    { label: 'Any', value: 'any' as const, count: counts.any },
    {
      label: 'Direct',
      value: 'direct' as const,
      count: counts.direct,
      swatchColor: APRS_STATION_DIRECT_MARKER_COLOR,
    },
    {
      label: 'Via digi',
      value: 'digi' as const,
      count: counts.digi,
      swatchColor: APRS_STATION_DIGI_MARKER_COLOR,
    },
  ];
}

const listHeardFilterItems = computed(() => heardSegmentItems(listHeardCounts.value));
const mapHeardFilterItems = computed(() => heardSegmentItems(mapHeardCounts.value));

const listHeardDropdownItems = computed(() =>
  listHeardFilterItems.value.map((item) => ({
    label: `${item.label} (${item.count})`,
    onSelect: () => {
      listHeard.value = item.value;
    },
  })),
);

const mapHeardDropdownItems = computed(() =>
  mapHeardFilterItems.value.map((item) => ({
    label: `${item.label} (${item.count})`,
    onSelect: () => {
      mapHeard.value = item.value;
    },
  })),
);

const listHeardDropdownLabel = computed(() => {
  const heard = listHeard.value;
  const item = listHeardFilterItems.value.find((entry) => entry.value === heard);

  return heard === 'any' ? 'Heard: Any' : `Heard: ${item?.label ?? heard}`;
});

const mapHeardDropdownLabel = computed(() => {
  const heard = mapHeard.value;
  const item = mapHeardFilterItems.value.find((entry) => entry.value === heard);

  return heard === 'any' ? 'Heard: Any' : `Heard: ${item?.label ?? heard}`;
});

const landingLastBeaconAt = landingFixture.value ? Date.now() - 4 * 60_000 : undefined;
const { lastBeaconLabel, beaconBlock, beaconSending, beaconNow } = useAprsBeaconActions(
  toRef(props, 'cardId'),
  mine,
  ageNowMs,
  {
    settings: () => (landingFixture.value ? landingDevFixture().aprsBeacon : undefined),
    lastBeaconAt: () => landingLastBeaconAt,
  },
);

watch(stations, (list) => {
  if (selectedCall.value && !list.some((station) => station.callsign === selectedCall.value)) {
    selectedCall.value = undefined;
    detailsCall.value = undefined;
  }
});

let aprsNowTimer: ReturnType<typeof setInterval> | undefined;
let ageNowTimer: ReturnType<typeof setInterval> | undefined;

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', onAprsSearchKeydown);
  }

  if (aprsNowTimer !== undefined) {
    clearInterval(aprsNowTimer);
  }

  if (ageNowTimer !== undefined) {
    clearInterval(ageNowTimer);
  }
});

const visibleMapTypeShapes = computed(() =>
  typeChipItems.value
    .filter((item) => mapTypeShown(item.key))
    .map((item) => item.shape),
);

const selected = computed(() => {
  if (!selectedCall.value) {
    return undefined;
  }

  const pool = selectionView.value === 'map' ? mapFilteredStations.value : listFilteredStations.value;

  return pool.find((station) => station.callsign === selectedCall.value);
});
const stationCount = computed(() => listFilteredStations.value.length);
const { virtualRows: stationRows, paddingTop: stationPadTop, paddingBottom: stationPadBottom } = useFixedVirtualRows(
  stationCount,
  stationScroller,
  80,
);
const tabs = computed<TabsItem[]>(() => aprsPanelTabsWithCounts(stations.value.length, messageCount.value));

watch(activeTab, () => {
  void nextTick(onScroll);
});

watch(
  () => route.query.aprs,
  (view) => {
    if (!landingFixture.value) {
      return;
    }

    if (view === 'map') {
      activeTab.value = 'map';
    } else if (view === 'messages') {
      activeTab.value = 'messages';
    }
  },
  { immediate: true },
);

const landingBeacon = computed(() => (landingFixture.value ? landingDevFixture().aprsBeacon : undefined));

const ownMapBeacon = computed(() =>
  resolveAprsMapOwnBeaconPosition(
    mine.value,
    landingBeacon.value ?? savedRadio.value?.aprsBeacon,
    antennaStore.value,
    savedRadio.value?.stationId,
  ),
);
const heardPlottedCount = computed(() => aprsMapFeatures(mapFilteredStations.value, undefined, aprsNowMs.value).features.length);
const hasOwnMapBeacon = computed(() => aprsMapOwnBeaconFeature(ownMapBeacon.value) !== undefined);
const plottedCount = computed(() => heardPlottedCount.value + (hasOwnMapBeacon.value ? 1 : 0));
const unlocatedCount = computed(() => aprsMapUnlocatedCount(mapFilteredStations.value));
const mapCaptionInput = computed(() => ({
  plottedCount: plottedCount.value,
  heardPlottedCount: heardPlottedCount.value,
  hasOwnBeacon: hasOwnMapBeacon.value,
  unlocatedCount: unlocatedCount.value,
  totalEntries: stations.value.length,
}));

const mapCaption = computed(() => aprsMapCaption(mapCaptionInput.value));

const aprsSettingsRevision = useState('aprs-station-settings-revision', () => 0);

const mapHelp = computed(() => {
  void aprsSettingsRevision.value;
  return aprsMapHelpText(mapCaptionInput.value, readAprsStationSettings(localStorage));
});

const landingAprsMessagesReady = useState('landing-aprs-messages-ready', () => false);
const landingAprsMapIdle = useState('landing-aprs-map-idle', () => false);
const landingAprsStationsReady = useState('landing-aprs-stations-ready', () => false);

watch(
  () => [landingFixture.value, activeTab.value, listFilteredStations.value.length, selected.value?.callsign] as const,
  ([landing, tab, count, callsign]) => {
    landingAprsStationsReady.value = Boolean(landing && tab === 'stations' && count > 0 && Boolean(callsign));
  },
  { immediate: true },
);

watch(
  () => [landingFixture.value, activeTab.value, heardPlottedCount.value, hasOwnMapBeacon.value] as const,
  ([landing, tab, plotted]) => {
    if (!landing || tab !== 'map' || plotted < 4) {
      landingAprsMapIdle.value = false;
      return;
    }

    nextTick(() => {
      aprsMap.value?.fit();
    });
  },
);

useLandingReady(
  () => {
    if (route.query.tab === 'aprs' && route.query.aprs !== 'map' && route.query.aprs !== 'messages') {
      return 'aprs-stations';
    }

    return route.query.aprs === 'messages' ? 'aprs-messages' : 'aprs-map';
  },
  () => {
    if (!landingFixture.value) {
      return false;
    }

    if (route.query.tab === 'aprs' && route.query.aprs !== 'map' && route.query.aprs !== 'messages') {
      return landingAprsStationsReady.value;
    }

    if (route.query.aprs === 'messages') {
      return landingAprsMessagesReady.value;
    }

    return activeTab.value === 'map' && heardPlottedCount.value >= 4 && hasOwnMapBeacon.value && landingAprsMapIdle.value;
  },
);

const detectFailure = computed(() => {
  const detail = hostSnapshot.value?.detectDetail ?? '';
  const setup = profile.value?.host?.setup ?? [];
  const recovery = profile.value?.host?.recovery ?? [];
  return [detail, ...setup, ...recovery].filter((line) => line.length > 0).join(' ');
});
const failureHeadline = computed(() => serialEventHeadline(hostSnapshot.value?.detectDetail ?? 'The TNC is not answering'));

const aprsComErrorReport = computed(() => {
  const message = hostSnapshot.value?.error ?? snapshot.value?.error;

  if (!message) {
    return undefined;
  }

  return radioErrorReportFromMessage(message, {
    operation: 'aprs',
    step: 'connect',
    port: hostSnapshot.value?.path,
  });
});

const detectFailureReport = computed(() => {
  if (hostSnapshot.value?.detectPhase !== 'failed') {
    return undefined;
  }

  const detail = hostSnapshot.value.detectDetail ?? '';

  if (detail.trim().length === 0) {
    return undefined;
  }

  return radioErrorReportFromMessage(detail, {
    operation: 'aprs',
    step: 'detect',
    port: hostSnapshot.value.path,
  });
});

watch(
  () => [props.cardId, profile.value?.host?.link] as const,
  () => {
    if (!props.cardId) {
      return;
    }

    host.setHostLink(props.cardId, profile.value?.host?.link);
  },
  { immediate: true },
);

watch(
  [listFilteredStations, mapFilteredStations, selectionView, stations, aprsNowMs],
  () => {
    if (!selectedCall.value) {
      return;
    }

    const pool = selectionView.value === 'map' ? mapFilteredStations.value : listFilteredStations.value;

    if (!pool.some((station) => station.callsign === selectedCall.value)) {
      selectedCall.value = undefined;
      detailsCall.value = undefined;
      return;
    }

    detailsCall.value = aprsMapDetailsCall(detailsCall.value, {
      type: 'retain',
      callsigns: pool.map((station) => station.callsign),
    });
  },
);

function onListTypesMenuToggle(type: AprsStationType, shown: boolean): void {
  if (shown !== listTypeShown(type)) {
    listToggleType(type);
  }
}

function onMapTypeChipToggle(key: string, enabled: boolean): void {
  const type = key as AprsStationType;

  if (enabled === mapTypeShown(type)) {
    return;
  }

  mapToggleType(type);
}

function resetListFilters(): void {
  listReset();
  stationQuery.value = '';
}

function resetMapFilters(): void {
  mapReset();
}

function toggleMapLegendHeard(next: AprsHeardFilter): void {
  mapHeard.value = mapHeard.value === next ? 'any' : next;
}

watch(
  () => [landingFixture.value, activeTab.value, listFilteredStations.value[0]?.callsign] as const,
  ([landing, tab, firstCall]) => {
    if (landing && tab === 'stations' && firstCall && !selectedCall.value) {
      selectStation(firstCall);
    }
  },
  { immediate: true },
);

const ackCall = computed(() => {
  const call = canonicalAx25Call(mine.value);

  return call ? formatAx25Call(call) : undefined;
});
const ackDetail = computed(() => {
  if (!ackCall.value) {
    return 'Off until My callsign is set. Not a read receipt.';
  }

  const live = kissListening.value ? '' : ' Resets each Connect.';

  return hostSnapshot.value?.ackOptIn
    ? `On for ${ackCall.value}. Answers later messages to that callsign only.${live}`
    : `Off for ${ackCall.value}. Turn on to send acks to later matching traffic.${live}`;
});

function onMine(value: string | number): void {
  const text = String(value);
  mine.value = text;

  if (!props.cardId) {
    return;
  }

  host.setIdentity(props.cardId, text);

  if (!landingFixture.value) {
    rememberAprsMyCall(props.cardId, text);
  }
}

function focusMineCallsign(): void {
  identityOpen.value = true;
}

function onAck(next: boolean): void {
  if (!props.cardId) {
    return;
  }

  host.setAckOptIn(props.cardId, Boolean(next));
}

watch(kissListening, (open) => {
  if (open && props.cardId && mine.value) {
    host.setIdentity(props.cardId, mine.value);
  }
});

function stationRowView(station: AprsStation) {
  const status = aprsHeardStatusForRow(station, aprsNowMs.value);
  const hopCount = aprsHopCount(station, aprsNowMs.value);

  return {
    callsign: station.callsign,
    displayName: aprsEntryDisplayName(station),
    hops: hopCount > 0 || status === 'digipeated' ? Math.max(1, hopCount) : 0,
    direct: status === 'direct',
    stale: aprsStaleBadgeVisible(station, aprsNowMs.value),
    age: formatAprsAge(station.lastHeardAt, ageNowMs.value),
    line2: aprsStationRowLine2(station, homePoint.value, distanceUnit.value),
    summary: aprsStationSummaryLine(station),
  };
}

const stationRowViews = computed(() =>
  stationRows.value.map((row) => {
    const station = listFilteredStations.value[row.index];

    return { key: station?.callsign ?? String(row.key), view: station ? stationRowView(station) : undefined };
  }),
);

watch(
  [listFilteredStations, mapFilteredStations],
  ([list, map]) => {
    requestVisible([...list, ...map].map((station) => station.callsign));
  },
  { immediate: true },
);

function selectStation(callsign: string | undefined): void {
  if (!callsign) {
    return;
  }

  selectionView.value = activeTab.value === 'map' ? 'map' : 'stations';
  selectedCall.value = callsign;
  detailsCall.value = aprsMapDetailsCall(detailsCall.value, { type: 'choose', callsign });
  aprsMap.value?.focus(callsign);
}

function dismissMapDetails(): void {
  const next = aprsMapDismissSelection(detailsCall.value);
  selectedCall.value = next.selectedCall;
  detailsCall.value = next.detailsCall;
}

</script>

<template>
  <!-- -mx-4 and -mt-2 cancel the workspace tab content padding and UTabs gap. -->
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden -mx-4 -mt-2">
    <AprsConnectionBar
      v-model:tab="activeTab"
      :tabs="tabs"
      :scrolled="scrolled"
    >
      <template v-if="profile?.host || landingFixture" #identity>
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <AprsIdentityPopover
            v-model:open="identityOpen"
            :mine="mine"
            :mine-error="mineError"
            :ack-opt-in="hostSnapshot?.ackOptIn === true"
            :ack-detail="ackDetail"
            :beacon-interval-minutes="beaconIntervalMinutes"
            :beacon-configured="Boolean(savedRadio?.aprsBeacon)"
            @update:mine="onMine"
            @update:ack-opt-in="onAck"
            @update:beacon-interval-minutes="onBeaconInterval"
            @open-beacon-settings="beaconPanel?.openModal()"
          />
          <template v-if="kissListening">
            <UTooltip v-if="activeMode === 'host'" :text="beaconBlock ?? ''" :disabled="!beaconBlock">
              <UButton
                size="xs"
                color="primary"
                variant="solid"
                label="◉ Beacon now"
                class="shrink-0"
                :loading="beaconSending"
                :disabled="Boolean(beaconBlock)"
                @click="beaconNow"
              />
            </UTooltip>
            <div class="min-w-0 flex-1" />
            <RadioStatusPill v-if="lastBeaconLabel" class="shrink-0 whitespace-nowrap" kind="beacon" :label="lastBeaconLabel" />
          </template>
        </div>
      </template>
    </AprsConnectionBar>
    <div
      ref="contentPane"
      class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3"
      @scroll.passive="onScroll"
    >
      <AprsBeacon v-show="false" ref="beaconPanel" :card-id="cardId" :mine="mine" />

      <RadioOfflineConnect
        v-if="offlineConnectVisible && savedRadio && aprsCard"
        compact
        :radio-name="savedRadio.name"
        :port-label="aprsCard.portLabel"
        :loading="aprsCard.connecting"
        :disabled="Boolean(aprsCard.connectTooltip)"
        :disabled-reason="aprsCard.connectTooltip"
        :description="stations.length > 0
          ? 'Offline. Showing stations heard earlier this session.'
          : 'Connect to decode APRS stations, messages, and map positions.'"
        @connect="requestAprsConnect"
      />

      <UAlert
      v-if="tncPreview"
      color="neutral"
      variant="subtle"
      icon="i-lucide-tags"
      title="Fixture TNC mode"
      description="The mode pill is sample detection state. No port was opened and nothing was written."
      class="mb-2 shrink-0"
      />

      <UAlert
      v-if="examplePackets"
      color="neutral"
      variant="subtle"
      icon="i-lucide-map"
      title="Example packets"
      :description="`These stations are sample monitor lines for the map layout, not a live radio. ${profile?.monitorNote ?? ''}`"
      class="mb-2 shrink-0"
      />

      <UAlert
      v-if="hostSnapshot?.detectPhase === 'failed'"
      color="warning"
      variant="subtle"
      icon="i-lucide-radio"
      :title="failureHeadline"
      class="mb-2 shrink-0"
      >
      <template #description>
        <UCollapsible :unmount-on-hide="false">
          <UButton color="neutral" variant="ghost" size="xs" label="Details" trailing-icon="i-lucide-chevron-down" />
          <template #content>
            <p class="mt-2 text-sm whitespace-pre-wrap">{{ detectFailure }}</p>
          </template>
        </UCollapsible>
        <SerialConnectionDiagnosisBlock v-if="detectFailureReport" :report="detectFailureReport" />
      </template>
      </UAlert>

      <UAlert
      v-if="snapshot?.error || hostSnapshot?.error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="APRS COM"
      class="mb-2 shrink-0"
      >
      <template #description>
        <p class="text-sm">{{ hostSnapshot?.error ?? snapshot?.error }}</p>
        <SerialConnectionDiagnosisBlock v-if="aprsComErrorReport" :report="aprsComErrorReport" />
      </template>
      </UAlert>

      <div v-show="activeTab === 'stations'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="@container flex min-h-0 flex-1 flex-col overflow-hidden pb-2">
          <div class="flex min-h-0 flex-1 flex-col @min-[42rem]:flex-row">
            <div
              ref="stationScroller"
              class="max-h-72 min-h-0 shrink-0 overflow-auto border-b border-default @min-[42rem]:max-h-none @min-[42rem]:w-[22rem] @min-[42rem]:self-stretch @min-[42rem]:border-r @min-[42rem]:border-b-0"
              @scroll.passive="onScroll"
            >
              <div class="flex flex-col gap-2 border-b border-default px-2 py-2">
                <UInput
                  ref="stationSearchInput"
                  v-model="stationQuery"
                  :placeholder="`Filter stations… (${searchShortcutLabel})`"
                  icon="i-lucide-search"
                  size="sm"
                  class="w-full"
                  autocapitalize="characters"
                />
                <div class="flex flex-wrap items-center gap-2 @max-[35rem]:hidden">
                  <span class="text-xs font-semibold text-muted">Heard</span>
                  <UiSegmented v-model="listHeard" :items="listHeardFilterItems" aria-label="Heard" />
                </div>
                <div class="hidden @max-[35rem]:block">
                  <UDropdownMenu :items="[listHeardDropdownItems]" :content="{ align: 'start' }">
                    <UButton color="neutral" variant="outline" size="sm" :label="listHeardDropdownLabel" trailing-icon="i-lucide-chevron-down" />
                  </UDropdownMenu>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <AprsTypesMenu
                    :items="typeChipItems"
                    :hidden-types="listHiddenTypes"
                    :type-shown="listTypeShown"
                    @toggle="onListTypesMenuToggle"
                  />
                  <AprsLastHeardMenu v-model="listLastHeardMs" />
                </div>
                <p class="text-xs tabular-nums text-muted" aria-live="polite">
                  Showing {{ listFilteredStations.length }} of {{ listSearchMatchedCount }} stations
                </p>
                <UButton color="neutral" variant="link" size="xs" class="self-start" label="Reset list filters" @click="resetListFilters" />
              </div>
              <p v-if="stations.length === 0" class="px-1 py-6 text-sm text-muted">
                No stations yet.
              </p>
              <p v-else-if="listFilteredStations.length === 0" class="px-1 py-6 text-sm text-muted">
                No stations match this filter.
              </p>
              <div v-else :style="{ paddingTop: `${stationPadTop}px`, paddingBottom: `${stationPadBottom}px` }">
                <button
                  v-for="{ key, view } in stationRowViews"
                  :key="key"
                  type="button"
                  class="flex min-h-[5rem] w-full flex-col justify-center gap-0.5 border-b border-default px-2 py-1 text-left"
                  :class="view && selected?.callsign === view.callsign ? 'v4-radio-row--selected' : ''"
                  :aria-current="view && selected?.callsign === view.callsign ? 'true' : undefined"
                  @click="selectStation(view?.callsign)"
                >
                  <template v-if="view">
                    <span class="flex w-full items-center justify-between gap-2">
                      <span class="flex min-w-0 flex-1 items-center gap-1.5">
                        <span class="truncate font-mono text-sm font-semibold text-highlighted">{{ view.displayName }}</span>
                        <CallsignLabel :callsign="view.callsign" class="min-w-0 truncate" />
                        <RadioStatusPill v-if="view.hops > 0" kind="hops" :label="aprsHopsLabel(view.hops)" :tone="aprsHopTone(view.hops)" />
                        <RadioStatusPill v-else-if="view.direct" kind="direct" label="Direct" />
                        <RadioStatusPill v-if="view.stale" kind="stale" label="Stale" />
                      </span>
                      <span class="shrink-0 text-xs tabular-nums text-muted">{{ view.age }}</span>
                    </span>
                    <span class="flex w-full items-center justify-between gap-2 text-xs text-muted">
                      <span class="truncate">{{ view.line2.left }}</span>
                      <span class="shrink-0 font-mono tabular-nums">{{ view.line2.right }}</span>
                    </span>
                    <span class="w-full truncate text-xs text-toned">{{ view.summary }}</span>
                  </template>
                </button>
              </div>
            </div>
            <div class="flex min-h-0 flex-1 flex-col overflow-hidden px-1 py-3 @min-[42rem]:px-4">
              <AprsStationInspector
                class="min-h-0 flex-1"
                :station="selected"
                :now-ms="aprsNowMs"
                :age-now-ms="ageNowMs"
                :mine="Boolean(selected && mine.trim().length > 0 && selected.callsign.toUpperCase().startsWith(mine.trim().toUpperCase().split('-')[0] ?? ''))"
                :mine-call="mine"
                :home="homePoint"
                :distance-unit="distanceUnit"
                :tune-block="tuneBlock"
                :sending="quickMessageSending"
                @message="openMessages"
                @quick-message="sendQuickMessage"
                @show-on-map="showStationOnMap"
                @log-qso="onLogQso"
                @tune-frequency="onTuneFrequency"
              />
            </div>
          </div>
        </div>
      </div>

      <div v-show="activeTab === 'map'" class="@container flex min-h-0 flex-1 flex-col overflow-hidden pb-2">
          <div class="flex shrink-0 items-stretch border-b border-default bg-muted">
            <div class="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-4 py-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <MapLayerChips
                aria-label="Station types"
                :items="typeChipItems"
                :counts="mapTypeChipCounts"
                :pressed="mapTypeShown"
                @toggle="onMapTypeChipToggle"
              >
                <template #leading>
                  <span class="pe-1 text-xs font-semibold text-muted">Types</span>
                </template>
              </MapLayerChips>
            </div>
            <div class="flex shrink-0 items-center gap-1.5 border-s border-default px-3 py-2">
              <span class="hidden max-w-[14rem] truncate whitespace-nowrap text-xs tabular-nums text-muted xl:inline" aria-live="polite">{{ mapCaption }}</span>
              <HelpTooltip :text="mapHelp" />
              <UButton
                class="shrink-0"
                icon="i-lucide-locate"
                color="neutral"
                variant="outline"
                size="sm"
                label="Fit stations"
                :disabled="plottedCount === 0"
                @click="aprsMap?.fit()"
              />
              <UButton
                class="shrink-0 whitespace-nowrap"
                color="neutral"
                variant="outline"
                size="sm"
                label="Reset filters"
                @click="resetMapFilters"
              />
            </div>
          </div>
          <p class="shrink-0 px-2 pt-1 text-xs tabular-nums text-muted @min-[48rem]:hidden" aria-live="polite">{{ mapCaption }}</p>
          <ContentToolbar background="canvas" class="v4-map-layer-toolbar shrink-0 flex-wrap gap-2 border-b border-default px-2 py-1.5">
            <div class="flex flex-wrap items-center gap-2 @max-[35rem]:hidden">
              <span class="text-xs font-semibold text-muted">Heard</span>
              <UiSegmented v-model="mapHeard" :items="mapHeardFilterItems" aria-label="Heard path" />
            </div>
            <div class="hidden @max-[35rem]:block">
              <UDropdownMenu :items="[mapHeardDropdownItems]" :content="{ align: 'start' }">
                <UButton
                  color="neutral"
                  variant="outline"
                  size="sm"
                  :label="mapHeardDropdownLabel"
                  trailing-icon="i-lucide-chevron-down"
                />
              </UDropdownMenu>
            </div>
            <AprsLastHeardMenu v-model="mapLastHeardMs" />
            <span class="text-xs text-muted">Filters this map only</span>
          </ContentToolbar>
          <div class="relative min-h-0 flex-1">
          <AprsMap
            ref="aprsMap"
            class="min-h-64 flex-1"
            :stations="mapFilteredStations"
            :selected-call="selectedCall"
            :details-call="detailsCall"
            :own-beacon="ownMapBeacon"
            :now-ms="aprsNowMs"
            @select="selectStation"
            @dismiss="dismissMapDetails"
          />
            <div class="pointer-events-none absolute inset-x-0 bottom-2 flex items-end justify-between gap-2 px-2">
              <MapLegendPill :legend-shapes="visibleMapTypeShapes">
                <section class="flex flex-col gap-1.5">
                  <h3 class="font-semibold text-highlighted">Heard path</h3>
                  <ul class="flex flex-col gap-1 text-toned">
                    <li>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-left"
                        :aria-pressed="mapHeard === 'direct'"
                        @click="toggleMapLegendHeard('direct')"
                      >
                        <span class="aprs-map__swatch" :style="{ backgroundColor: APRS_STATION_DIRECT_MARKER_COLOR }" />
                        Direct
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-left"
                        :aria-pressed="mapHeard === 'digi'"
                        @click="toggleMapLegendHeard('digi')"
                      >
                        <span class="aprs-map__swatch" :style="{ backgroundColor: APRS_STATION_DIGI_MARKER_COLOR }" />
                        Digipeated
                      </button>
                    </li>
                  </ul>
                </section>
                <section v-if="visibleMapTypeShapes.length > 0" class="flex flex-col gap-1.5">
                  <h3 class="font-semibold text-highlighted">Types shown</h3>
                  <ul class="flex flex-wrap gap-x-3 gap-y-1">
                    <li
                      v-for="item in typeChipItems.filter((entry) => mapTypeShown(entry.key))"
                      :key="item.key"
                      class="inline-flex items-center gap-1.5 text-toned"
                    >
                      <MapLayerShapeIcon :shape="item.shape" :size="12" />
                      {{ item.label }}
                    </li>
                  </ul>
                </section>
                <section class="flex flex-col gap-1 text-toned">
                  <p class="inline-flex items-center gap-1.5">
                    <span class="aprs-map__swatch" :style="{ backgroundColor: APRS_STATION_SELECTED_COLOR }" />
                    Selected
                  </p>
                  <p v-if="hasOwnMapBeacon" class="inline-flex items-center gap-1.5">
                    <span
                      class="aprs-map__swatch aprs-map__swatch--beacon"
                      :style="{ backgroundColor: APRS_OWN_BEACON_MARKER_COLOR, boxShadow: `0 0 0 2px ${APRS_OWN_BEACON_RING_COLOR}` }"
                    />
                    My beacon
                  </p>
                </section>
                <section v-if="callsignSettings.enabled" class="flex flex-col gap-1.5">
                  <h3 class="font-semibold text-highlighted">Names on labels</h3>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-left text-toned"
                    :aria-pressed="callsignSettings.mapLabels"
                    @click="updateCallsignSettings({ mapLabels: !callsignSettings.mapLabels })"
                  >
                    Show operator first names on map pins
                  </button>
                </section>
              </MapLegendPill>
            </div>
          </div>
          <p v-if="plottedCount === 0" class="shrink-0 px-2 text-sm text-muted">
            No decoded positions yet. Stations without a position stay in the list.
          </p>
      </div>

      <div v-show="activeTab === 'messages'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AprsMessages ref="messagesPanel" :card-id="cardId" :mine="mine" @focus-mine="focusMineCallsign" @count="messageCount = $event" />
      </div>

    </div>

    <StationLogEditor v-model:open="editorOpen" :defaults="logDefaults" @save="onSaveContact" />
  </div>
</template>

<style scoped>
.aprs-map__swatch {
  display: inline-block;
  height: 0.65rem;
  width: 0.65rem;
  border-radius: 9999px;
  border: 1px solid rgb(255 255 255 / 0.9);
}

.aprs-map__swatch--beacon {
  height: 0.75rem;
  width: 0.75rem;
}
</style>
