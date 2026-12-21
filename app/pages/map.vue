<script setup lang="ts">
import {
  LngLatBounds,
  type GeoJSONSource,
  type LngLat,
  type LngLatLike,
  type Map as MapLibreMap,
  type MapGeoJSONFeature,
  type MapLayerMouseEvent,
} from 'maplibre-gl';
import {
  channelMapBandColor,
  channelMapBounds,
  channelMapLegendBands,
} from '~/utils/channel-map';
import { CHANNEL_MAP_EMPTY_STYLE } from '~/utils/map-canvas';
import { landingDevFixture, LANDING_STATION_BUCKMAN_ID } from '~/utils/landing-dev-fixture';
import { mapDevFixture } from '~/utils/map-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import {
  mapChannelFeatures,
  mapChannelRows,
  mapChannelUnlocatedCount,
  mapChannelUnlocatedMessage,
  MAP_QSO_GRID_CENTER_NOTE,
  MAP_STATION_OTHER_PIN_COLOR,
  mapQsoFeatures,
  mapQsoUnmappedCount,
  mapQsoUnmappedMessage,
  mapRepeaterChannels,
  mapRepeaterFeatures,
  mapRepeaterUnlocatedCount,
  mapRepeaterUnlocatedMessage,
  mapStationAntennas,
  mapStationFeatures,
  mapStationHomeUnlocated,
  mapStationHomeUnlocatedMessage,
  mapStationOtherUnlocatedCount,
  mapStationOtherUnlocatedMessage,
  MAP_TRIP_FEATURE_LINE,
  MAP_TRIP_LINE_CAPTION,
  mapTripDistanceStart,
  mapTripFeatures,
  mapTripHasSelectedTripGroups,
  mapTripNeedsStartMessage,
  mapAprsDismissPopupOnBackgroundClick,
  mapAprsFeatures,
  mapAprsPopupLines,
  storedLibraryGroups,
} from '~/utils/map-page-layers';
import {
  APRS_STATION_DIGI_MARKER_COLOR,
  APRS_STATION_DIRECT_MARKER_COLOR,
} from '~/utils/aprs-heard';
import {
  APRS_STATION_SENT_MARKER_COLOR,
  aprsStationLabelLayout,
  aprsStationLabelPaint,
} from '~/utils/aprs-map';
import type { AprsStation } from '~/utils/aprs-stations';
import { HOME_STATION_ID, type RadioStation } from '~/utils/antenna-station';
import {
  MAP_PAGE_ALL_STORED_GROUPS,
  MAP_PAGE_LAYER_CONTROLS,
  mapTripSelectorLabel,
  mapTripSelectorVisible,
  nextMapPageGroupSelection,
  resetMapPageLayers,
  DEFAULT_MAP_PAGE_SETTINGS,
  readMapPageSettings,
  writeMapPageSettings,
  type MapPageLayerControlKey,
  type MapPageSettings,
} from '~/utils/map-page-settings';
import {
  QSL_MARKER_COLOR,
  resolveMapStyleUrl,
  STATION_PIN_COLOR,
  stationLogMapPoints,
  type StationLogMapPoint,
} from '~/utils/station-log-map';
import { programLibraryChannelsIntoSlots } from '~/utils/channel-edit';
import { isTripChannelGroup } from '~/utils/channel-groups';
import {
  addToRadioRowsWithoutErrors,
  addToRadioValidationRows,
} from '~/utils/channel-validation';
import type { SavedChannel } from '~/utils/saved-channels-db';
import { useAprsSharedStations } from '~/composables/useAprsShared';
import { useLandingReady } from '~/composables/useLandingReady';
import {
  MAP_PAGE_HELP,
  mapLayerPlottableCounts,
  mapNotPlottedItemCount,
  mapNotPlottedItems,
  mapPlottedContactCount,
  mapPlottedPillLabel,
  mapTotalPlottedCount,
} from '~/utils/map-page-status';
import { formatMapCursorReadout } from '~/utils/map-geo';
import {
  ensureMapPageMarkerImages,
  MAP_MARKER_IMAGE_IDS,
  aprsMarkerColorExpression,
  channelBandIconColorExpression,
  contactMarkerImageExpression,
} from '~/utils/map-marker-images';
import type { MapInspectorAction, MapInspectorModel } from '~/utils/map-inspector';
import {
  mapInspectorChannelAsRadio,
  mapInspectorForAprs,
  mapInspectorForChannel,
  mapInspectorForContact,
  mapInspectorForStation,
  mapInspectorForTripLine,
  mapInspectorForTripStop,
} from '~/utils/map-inspector';
import { mapPageChannelsDeepLink, mapPageLogDeepLink } from '~/utils/map-page-deep-links';
import { mapPageShortcutAction } from '~/utils/map-page-shortcuts';
import { buildMapSearchIndex, searchMap, type MapSearchEntry } from '~/utils/map-quick-search';

useHead({ title: 'Map' });

interface ClusterLayerIds {
  sourceId: string;
  clusterLayerId: string;
  clusterCountLayerId: string;
  unclusteredLayerId: string;
}

const REPEATER_LAYER_IDS: ClusterLayerIds = {
  sourceId: 'map-repeaters',
  clusterLayerId: 'map-repeaters-clusters',
  clusterCountLayerId: 'map-repeaters-cluster-count',
  unclusteredLayerId: 'map-repeaters-unclustered',
};

const CHANNEL_LAYER_IDS: ClusterLayerIds = {
  sourceId: 'map-channels',
  clusterLayerId: 'map-channels-clusters',
  clusterCountLayerId: 'map-channels-cluster-count',
  unclusteredLayerId: 'map-channels-unclustered',
};

const CONTACT_LAYER_IDS: ClusterLayerIds = {
  sourceId: 'map-contacts',
  clusterLayerId: 'map-contacts-clusters',
  clusterCountLayerId: 'map-contacts-cluster-count',
  unclusteredLayerId: 'map-contacts-unclustered',
};

const STATION_SOURCE_ID = 'map-stations';
const STATION_HOME_LAYER_ID = 'map-stations-home';
const STATION_OTHER_LAYER_ID = 'map-stations-other';
const TRIP_SOURCE_ID = 'map-trips';
const TRIP_LINE_LAYER_ID = 'map-trips-lines';
const TRIP_STOP_LAYER_ID = 'map-trips-stops';
const TRIP_LABEL_LAYER_ID = 'map-trips-labels';

const APRS_SOURCE_ID = 'map-aprs';
const APRS_CIRCLE_LAYER_ID = 'map-aprs-circle';
const APRS_LABEL_LAYER_ID = 'map-aprs-label';

const route = useRoute();
const { settled: onboardingSettled } = useOnboarding();
const colorMode = useColorMode();
const { mapStyle, customMapStyleUrl } = useAppearanceSettings();
const { channels: libraryChannels, groups: allGroups, memberships, refresh } = useSavedChannels();
const { qsos: libraryQsos, refresh: refreshStationLog } = useStationLog();
const { stations: libraryStations, antennas: libraryAntennas, selectedStationId } = useStationAntennas();
const { snapshots: aprsSnapshots, watchCard: watchAprsCard } = useAprs();
const sharedAprsStations = useAprsSharedStations();
const { settings: timeDisplay } = useTimeDisplay();
const { unit: distanceUnit } = useDistanceUnit();
const { addTargets, addChannels } = useRadio();
const { radios } = useSavedRadios();
const { assessmentFor, choiceForRadio } = useOperatorLicense();
const router = useRouter();
const mapQuickSearchRef = useTemplateRef('mapQuickSearch');

const useMapFixture = computed(() => import.meta.dev && route.query.fixture === 'map');
const useLandingFixture = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));

const fixture = computed(() => {
  if (useMapFixture.value) {
    return mapDevFixture();
  }

  if (useLandingFixture.value) {
    const data = landingDevFixture();

    return {
      channels: data.channels,
      groups: data.groups,
      memberships: data.memberships,
      stations: data.stations,
      antennas: [],
      qsos: [],
      aprsStations: [],
    };
  }

  return undefined;
});

const useFixture = computed(() => useMapFixture.value || useLandingFixture.value);

const channels = computed(() => fixture.value?.channels ?? libraryChannels.value);
const groups = computed(() => fixture.value?.groups ?? allGroups.value);
const groupMemberships = computed(() => fixture.value?.memberships ?? memberships.value);
const logQsos = computed(() => fixture.value?.qsos ?? libraryQsos.value);
const mapStations = computed(() => fixture.value?.stations ?? libraryStations.value);
const mapAntennas = computed(() => fixture.value?.antennas ?? libraryAntennas.value);

const watchedAprsCards = new Set<string>();

function watchHeardAprsCards(): void {
  for (const cardId of Object.keys(aprsSnapshots.value)) {
    if (watchedAprsCards.has(cardId)) {
      continue;
    }

    watchedAprsCards.add(cardId);
    watchAprsCard(cardId);
  }
}

watchHeardAprsCards();
watch(aprsSnapshots, watchHeardAprsCards);

watch(timeDisplay, () => {
  if (!selectedAprsCallsign || !inspectorModel.value) {
    return;
  }

  const station = aprsByCall.value.get(selectedAprsCallsign);

  if (station) {
    inspectorModel.value = mapInspectorForAprs(station, inspectorContext.value);
  }
});

watch(aprsNowMs, () => {
  if (!selectedAprsCallsign || !inspectorModel.value) {
    return;
  }

  const station = aprsByCall.value.get(selectedAprsCallsign);

  if (station) {
    inspectorModel.value = mapInspectorForAprs(station, inspectorContext.value);
  }
});

const heardAprsStations = computed(() => {
  if (fixture.value) {
    return fixture.value.aprsStations;
  }

  return sharedAprsStations.value;
});

const storedGroups = computed(() => storedLibraryGroups(groups.value));

const pageSettings = ref<MapPageSettings>(
  landingFixtureEnabled(import.meta.dev, route.query.fixture)
    ? { ...DEFAULT_MAP_PAGE_SETTINGS }
    : readMapPageSettings(),
);

const mapCanvas = useTemplateRef('mapCanvas');
const loadError = shallowRef<string | undefined>();
const usingEmptyStyle = shallowRef(false);
const inspectorModel = shallowRef<MapInspectorModel | undefined>();
const inspectorChannelId = shallowRef<string | undefined>();
const inspectorQsoId = shallowRef<string | undefined>();
const inspectorOpen = computed(() => inspectorModel.value !== undefined);
const searchQuery = ref('');
const searchOpen = ref(false);
const cursorReadout = ref('');
const addToRadioOpen = ref(false);
const addToRadioChannels = shallowRef<SavedChannel[]>([]);
const addToRadioPending = ref(false);

const styleUrl = computed(() => resolveMapStyleUrl(mapStyle.value, colorMode.value, customMapStyleUrl.value));

const repeaterRows = computed(() =>
  mapRepeaterChannels(channels.value, groupMemberships.value, groups.value, pageSettings.value.groupSelection),
);

const repeaterFeatureCollection = computed(() => {
  if (!pageSettings.value.repeaters) {
    return { type: 'FeatureCollection' as const, features: [] };
  }

  return mapRepeaterFeatures(
    channels.value,
    groupMemberships.value,
    groups.value,
    pageSettings.value.groupSelection,
  );
});

const channelRows = computed(() =>
  mapChannelRows(channels.value, groupMemberships.value, groups.value, pageSettings.value.groupSelection),
);

const channelFeatureCollection = computed(() => {
  if (!pageSettings.value.channels) {
    return { type: 'FeatureCollection' as const, features: [] };
  }

  return mapChannelFeatures(
    channels.value,
    groupMemberships.value,
    groups.value,
    pageSettings.value.groupSelection,
  );
});

const contactFeatureCollection = computed(() => {
  if (!pageSettings.value.log) {
    return { type: 'FeatureCollection' as const, features: [] };
  }

  return mapQsoFeatures(logQsos.value);
});

const contactPoints = computed(() => stationLogMapPoints(logQsos.value));

const contactPointByKey = computed(() => {
  const byKey = new Map<string, StationLogMapPoint>();

  for (const point of contactPoints.value) {
    byKey.set(point.locationKey, point);
  }

  return byKey;
});

const contactUnmappedCount = computed(() => mapQsoUnmappedCount(logQsos.value));

const contactUnmappedMessage = computed(() =>
  mapQsoUnmappedMessage(contactUnmappedCount.value, logQsos.value.length),
);

const stationFeatureCollection = computed(() => {
  if (!pageSettings.value.stations) {
    return { type: 'FeatureCollection' as const, features: [] };
  }

  return mapStationFeatures(mapStations.value);
});

const stationById = computed(() => {
  const byId = new Map<string, RadioStation>();

  for (const station of mapStations.value) {
    byId.set(station.id, station);
  }

  return byId;
});

const stationHomeUnlocatedMessage = computed(() => mapStationHomeUnlocatedMessage(mapStations.value));

const stationOtherUnlocatedMessage = computed(() => mapStationOtherUnlocatedMessage(mapStations.value));

const landingMapStationId = computed(() =>
  useLandingFixture.value ? LANDING_STATION_BUCKMAN_ID : selectedStationId.value,
);

const tripDistanceStart = computed(() => mapTripDistanceStart(mapStations.value, landingMapStationId.value));

const tripFeatureCollection = computed(() => {
  if (!pageSettings.value.trips) {
    return { type: 'FeatureCollection' as const, features: [] };
  }

  return mapTripFeatures(
    groups.value,
    channels.value,
    groupMemberships.value,
    pageSettings.value.groupSelection,
    tripDistanceStart.value,
  );
});

const aprsByCall = computed(() => {
  const byCall = new Map<string, AprsStation>();

  for (const station of heardAprsStations.value) {
    byCall.set(station.callsign, station);
  }

  return byCall;
});

const aprsNowMs = ref(Date.now());

let aprsNowTimer: ReturnType<typeof setInterval> | undefined;

const aprsFeatureCollection = computed(() => {
  if (!pageSettings.value.aprs) {
    return { type: 'FeatureCollection' as const, features: [] };
  }

  return mapAprsFeatures(heardAprsStations.value, aprsNowMs.value);
});

const tripNeedsStartMessage = computed(() => {
  if (!pageSettings.value.trips) {
    return undefined;
  }

  return mapTripNeedsStartMessage(
    mapStations.value,
    groups.value,
    pageSettings.value.groupSelection,
    landingMapStationId.value,
  );
});

const showTripCaption = computed(
  () =>
    pageSettings.value.trips &&
    mapTripHasSelectedTripGroups(groups.value, pageSettings.value.groupSelection),
);

const landingMapHasTripLine = computed(() =>
  tripFeatureCollection.value.features.some((feature) => feature.properties?.featureType === MAP_TRIP_FEATURE_LINE),
);

const mapLandingIdle = shallowRef(false);

useLandingReady(
  () => 'map',
  () =>
    useLandingFixture.value &&
    onboardingSettled.value &&
    mapReady.value &&
    mapLandingIdle.value &&
    !usingEmptyStyle.value &&
    !loadError.value &&
    showTripCaption.value &&
    landingMapHasTripLine.value,
);

const contactLegend = computed(() => {
  const items: { key: string; label: string; color: string }[] = [
    { key: 'none', label: 'No card', color: QSL_MARKER_COLOR.none },
    { key: 'sent', label: 'Card sent', color: QSL_MARKER_COLOR.sent },
    { key: 'received', label: 'Card received', color: QSL_MARKER_COLOR.received },
    { key: 'both', label: 'Both', color: QSL_MARKER_COLOR.both },
  ];

  if (contactPoints.value.some((point) => point.status === 'mixed')) {
    items.push({ key: 'mixed', label: 'Mixed', color: QSL_MARKER_COLOR.mixed });
  }

  return items;
});

const repeaterUnlocatedCount = computed(() =>
  mapRepeaterUnlocatedCount(
    channels.value,
    groupMemberships.value,
    groups.value,
    pageSettings.value.groupSelection,
  ),
);

const channelUnlocatedCount = computed(() =>
  mapChannelUnlocatedCount(
    channels.value,
    groupMemberships.value,
    groups.value,
    pageSettings.value.groupSelection,
  ),
);

const repeaterUnlocatedMessage = computed(() =>
  mapRepeaterUnlocatedMessage(repeaterUnlocatedCount.value, repeaterRows.value.length),
);

const channelUnlocatedMessage = computed(() =>
  mapChannelUnlocatedMessage(channelUnlocatedCount.value, channelRows.value.length),
);

const repeaterLegend = computed(() =>
  channelMapLegendBands(repeaterFeatureCollection.value.features).map((band) => ({
    band,
    color: channelMapBandColor(band),
  })),
);

const channelLegend = computed(() =>
  channelMapLegendBands(channelFeatureCollection.value.features).map((band) => ({
    band,
    color: channelMapBandColor(band),
  })),
);

const groupItems = computed(() => storedGroups.value.map((group) => ({ id: group.id, label: group.name })));

const selectedGroupIds = computed({
  get(): string[] {
    const ids = storedGroups.value.map((group) => group.id);

    if (pageSettings.value.groupSelection === MAP_PAGE_ALL_STORED_GROUPS) {
      return ids;
    }

    return pageSettings.value.groupSelection.filter((groupId) => ids.includes(groupId));
  },
  set(value: string[]) {
    const storedIds = storedGroups.value.map((group) => group.id);

    pageSettings.value = {
      ...pageSettings.value,
      groupSelection: nextMapPageGroupSelection({
        current: pageSettings.value.groupSelection,
        tripsEnabled: pageSettings.value.trips,
        proposedIds: value,
        storedGroupIds: storedIds,
      }),
    };
    persistSettings();
  },
});

let selectedAprsCallsign: string | undefined;
let listenersBound = false;
let stationNicknamesShown: boolean | undefined;
let tripLabelsShown: boolean | undefined;
let aprsLabelsShown: boolean | undefined;
const aprsPointerBound = new Set<string>();
const mapReady = shallowRef(false);
let suppressCameraSave = false;
let cameraSaveTimer: ReturnType<typeof setTimeout> | undefined;
function mapInstance(): MapLibreMap | undefined {
  return mapCanvas.value?.map;
}

function geoJsonSource(instance: MapLibreMap, sourceId: string): GeoJSONSource | undefined {
  const source = instance.getSource(sourceId);

  if (!source || source.type !== 'geojson') {
    return undefined;
  }

  return source;
}

function persistSettings(): void {
  if (useLandingFixture.value) {
    return;
  }

  writeMapPageSettings(pageSettings.value);
}

function restoreCamera(instance: MapLibreMap): void {
  const camera = pageSettings.value.camera;

  if (!camera) {
    return;
  }

  suppressCameraSave = true;
  instance.jumpTo({
    center: [camera.longitude, camera.latitude],
    zoom: camera.zoom,
  });
  window.setTimeout(() => {
    suppressCameraSave = false;
  }, 0);
}

function scheduleCameraSave(instance: MapLibreMap): void {
  if (suppressCameraSave) {
    return;
  }

  if (cameraSaveTimer) {
    clearTimeout(cameraSaveTimer);
  }

  cameraSaveTimer = setTimeout(() => {
    const center = instance.getCenter();
    const zoom = instance.getZoom();

    pageSettings.value = {
      ...pageSettings.value,
      camera: {
        longitude: center.lng,
        latitude: center.lat,
        zoom,
      },
    };
    persistSettings();
  }, 300);
}

function ensureOtherStationLayer(instance: MapLibreMap, showSymbols: boolean): void {
  if (instance.getLayer(STATION_OTHER_LAYER_ID)) {
    instance.removeLayer(STATION_OTHER_LAYER_ID);
  }

  instance.addLayer({
    id: STATION_OTHER_LAYER_ID,
    type: 'symbol',
    source: STATION_SOURCE_ID,
    filter: ['==', ['get', 'role'], 'station'],
    layout: showSymbols
      ? {
          'icon-image': MAP_MARKER_IMAGE_IDS.stationOtherPin,
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
          'text-field': ['get', 'nickname'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 12,
          'text-anchor': 'top',
          'text-offset': [0, 0.15],
          'text-optional': true,
        }
      : {
          'icon-image': MAP_MARKER_IMAGE_IDS.stationOtherPin,
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
        },
    paint: showSymbols
      ? {
          'text-color': '#f8fafc',
          'text-halo-color': '#0f172a',
          'text-halo-width': 1.25,
        }
      : {},
  });
}

function ensureStationLayers(instance: MapLibreMap, showSymbols: boolean): void {

  if (!instance.getSource(STATION_SOURCE_ID)) {
    stationNicknamesShown = undefined;
    instance.addSource(STATION_SOURCE_ID, {
      type: 'geojson',
      data: stationFeatureCollection.value,
    });
  }

  if (!instance.getLayer(STATION_HOME_LAYER_ID)) {
    instance.addLayer({
      id: STATION_HOME_LAYER_ID,
      type: 'symbol',
      source: STATION_SOURCE_ID,
      filter: ['==', ['get', 'role'], 'home'],
      layout: {
        'icon-image': MAP_MARKER_IMAGE_IDS.stationHomePin,
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
      },
    });
  }

  if (!instance.getLayer(STATION_OTHER_LAYER_ID)) {
    stationNicknamesShown = undefined;
  }

  if (stationNicknamesShown !== showSymbols) {
    ensureOtherStationLayer(instance, showSymbols);
    stationNicknamesShown = showSymbols;
  }
}

function ensureTripLabelLayer(instance: MapLibreMap, showSymbols: boolean): void {
  if (instance.getLayer(TRIP_LABEL_LAYER_ID)) {
    instance.removeLayer(TRIP_LABEL_LAYER_ID);
  }

  if (!showSymbols) {
    return;
  }

  instance.addLayer({
    id: TRIP_LABEL_LAYER_ID,
    type: 'symbol',
    source: TRIP_SOURCE_ID,
    filter: ['==', ['geometry-type'], 'LineString'],
    layout: {
      'symbol-placement': 'line',
      'text-field': ['get', 'groupName'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 12,
      'text-optional': true,
    },
    paint: {
      'text-color': '#f8fafc',
      'text-halo-color': '#0f172a',
      'text-halo-width': 1.25,
    },
  });
}

function ensureTripLayers(instance: MapLibreMap, showSymbols: boolean): void {
  if (!instance.getSource(TRIP_SOURCE_ID)) {
    tripLabelsShown = undefined;
    instance.addSource(TRIP_SOURCE_ID, {
      type: 'geojson',
      data: tripFeatureCollection.value,
    });
  }

  if (!instance.getLayer(TRIP_LINE_LAYER_ID)) {
    instance.addLayer({
      id: TRIP_LINE_LAYER_ID,
      type: 'line',
      source: TRIP_SOURCE_ID,
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: {
        'line-color': ['get', 'lineColor'],
        'line-width': 3,
        'line-dasharray': [2, 2],
        'line-opacity': 0.9,
      },
    });
  }

  if (!instance.getLayer(TRIP_STOP_LAYER_ID)) {
    instance.addLayer({
      id: TRIP_STOP_LAYER_ID,
      type: 'symbol',
      source: TRIP_SOURCE_ID,
      filter: ['==', ['geometry-type'], 'Point'],
      layout: {
        'icon-image': MAP_MARKER_IMAGE_IDS.tripStop,
        'icon-size': 0.85,
        'icon-allow-overlap': true,
      },
      paint: {
        'icon-color': ['get', 'lineColor'],
      },
    });
  }

  if (!instance.getLayer(TRIP_LABEL_LAYER_ID)) {
    tripLabelsShown = undefined;
  }

  if (tripLabelsShown !== showSymbols) {
    ensureTripLabelLayer(instance, showSymbols);
    tripLabelsShown = showSymbols;
  }
}

function ensureContactClusterLayers(
  instance: MapLibreMap,
  data: typeof contactFeatureCollection.value,
  showSymbols: boolean,
): void {
  const ids = CONTACT_LAYER_IDS;

  if (!instance.getSource(ids.sourceId)) {
    instance.addSource(ids.sourceId, {
      type: 'geojson',
      data,
      cluster: true,
      clusterMaxZoom: 12,
      clusterRadius: 50,
    });

    instance.addLayer({
      id: ids.clusterLayerId,
      type: 'circle',
      source: ids.sourceId,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#334155',
        'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 25, 22],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.92,
      },
    });

    if (showSymbols) {
      instance.addLayer({
        id: ids.clusterCountLayerId,
        type: 'symbol',
        source: ids.sourceId,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 12,
        },
        paint: {
          'text-color': '#f8fafc',
        },
      });
    }

    instance.addLayer({
      id: ids.unclusteredLayerId,
      type: 'symbol',
      source: ids.sourceId,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': contactMarkerImageExpression(),
        'icon-size': ['interpolate', ['linear'], ['get', 'count'], 1, 0.85, 8, 1.15],
        'icon-allow-overlap': true,
      },
    });
  } else if (showSymbols && !instance.getLayer(ids.clusterCountLayerId)) {
    instance.addLayer({
      id: ids.clusterCountLayerId,
      type: 'symbol',
      source: ids.sourceId,
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 12,
      },
      paint: {
        'text-color': '#f8fafc',
      },
    });
  } else if (!showSymbols && instance.getLayer(ids.clusterCountLayerId)) {
    instance.removeLayer(ids.clusterCountLayerId);
  }
}

function ensureClusterLayers(
  instance: MapLibreMap,
  ids: ClusterLayerIds,
  data: typeof repeaterFeatureCollection.value,
  showSymbols: boolean,
  kind: 'repeater' | 'channel',
): void {
  const unclusteredIcon =
    kind === 'repeater' ? repeaterUnclusteredIconLayout() : channelUnclusteredIconLayout();
  if (!instance.getSource(ids.sourceId)) {
    instance.addSource(ids.sourceId, {
      type: 'geojson',
      data,
      cluster: true,
      clusterMaxZoom: 12,
      clusterRadius: 50,
    });

    instance.addLayer({
      id: ids.clusterLayerId,
      type: 'circle',
      source: ids.sourceId,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#334155',
        'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 25, 22],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.92,
      },
    });

    if (showSymbols) {
      instance.addLayer({
        id: ids.clusterCountLayerId,
        type: 'symbol',
        source: ids.sourceId,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 12,
        },
        paint: {
          'text-color': '#f8fafc',
        },
      });
    }

    instance.addLayer({
      id: ids.unclusteredLayerId,
      type: 'symbol',
      source: ids.sourceId,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': unclusteredIcon,
        'icon-size': 1,
        'icon-allow-overlap': true,
      },
      paint: {
        'icon-color': channelBandIconColorExpression(),
      },
    });
  } else if (showSymbols && !instance.getLayer(ids.clusterCountLayerId)) {
    instance.addLayer({
      id: ids.clusterCountLayerId,
      type: 'symbol',
      source: ids.sourceId,
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 12,
      },
      paint: {
        'text-color': '#f8fafc',
      },
    });
  } else if (!showSymbols && instance.getLayer(ids.clusterCountLayerId)) {
    instance.removeLayer(ids.clusterCountLayerId);
  }
}

function onAprsClick(event: MapLayerMouseEvent): void {
  const callsign = event.features?.[0]?.properties?.callsign;

  if (typeof callsign !== 'string' || callsign.length === 0) {
    return;
  }

  event.originalEvent?.stopPropagation();
  openAprsInspector(callsign);
}

function bindAprsLayerPointer(instance: MapLibreMap, layerId: string): void {
  if (!instance.getLayer(layerId) || aprsPointerBound.has(layerId)) {
    return;
  }

  aprsPointerBound.add(layerId);
  instance.on('click', layerId, onAprsClick);
  instance.on('mouseenter', layerId, () => {
    instance.getCanvas().style.cursor = 'pointer';
  });
  instance.on('mouseleave', layerId, () => {
    instance.getCanvas().style.cursor = '';
  });
}

function ensureAprsLabelLayer(instance: MapLibreMap, showSymbols: boolean): void {
  if (instance.getLayer(APRS_LABEL_LAYER_ID)) {
    instance.removeLayer(APRS_LABEL_LAYER_ID);
    aprsPointerBound.delete(APRS_LABEL_LAYER_ID);
  }

  if (!showSymbols) {
    return;
  }

  instance.addLayer({
    id: APRS_LABEL_LAYER_ID,
    type: 'symbol',
    source: APRS_SOURCE_ID,
    layout: aprsStationLabelLayout(),
    paint: aprsStationLabelPaint(),
  });
}

function ensureAprsLayers(instance: MapLibreMap, showSymbols: boolean): void {
  if (!instance.getSource(APRS_SOURCE_ID)) {
    aprsLabelsShown = undefined;
    aprsPointerBound.clear();
    instance.addSource(APRS_SOURCE_ID, {
      type: 'geojson',
      data: aprsFeatureCollection.value,
    });
  }

  if (!instance.getLayer(APRS_CIRCLE_LAYER_ID)) {
    instance.addLayer({
      id: APRS_CIRCLE_LAYER_ID,
      type: 'symbol',
      source: APRS_SOURCE_ID,
      layout: {
        'icon-image': MAP_MARKER_IMAGE_IDS.aprsTriangle,
        'icon-size': 1,
        'icon-allow-overlap': true,
      },
      paint: {
        'icon-color': aprsMarkerColorExpression(),
      },
    });
  }

  if (!instance.getLayer(APRS_LABEL_LAYER_ID)) {
    aprsLabelsShown = undefined;
  }

  if (aprsLabelsShown !== showSymbols) {
    ensureAprsLabelLayer(instance, showSymbols);
    aprsLabelsShown = showSymbols;
  }

  if (listenersBound) {
    bindAprsLayerPointer(instance, APRS_CIRCLE_LAYER_ID);
    bindAprsLayerPointer(instance, APRS_LABEL_LAYER_ID);
  }
}

function repeaterUnclusteredIconLayout(): ['literal', string] {
  return ['literal', MAP_MARKER_IMAGE_IDS.repeaterDiamond];
}

function channelUnclusteredIconLayout(): ['literal', string] {
  return ['literal', MAP_MARKER_IMAGE_IDS.channelRing];
}

function ensureLayers(instance: MapLibreMap): void {
  const showSymbols = !usingEmptyStyle.value;

  ensureMapPageMarkerImages(instance);
  ensureClusterLayers(instance, REPEATER_LAYER_IDS, repeaterFeatureCollection.value, showSymbols, 'repeater');
  ensureClusterLayers(instance, CHANNEL_LAYER_IDS, channelFeatureCollection.value, showSymbols, 'channel');
  ensureContactClusterLayers(instance, contactFeatureCollection.value, showSymbols);
  ensureStationLayers(instance, showSymbols);
  ensureTripLayers(instance, showSymbols);
  ensureAprsLayers(instance, showSymbols);
}

function syncData(instance: MapLibreMap): void {
  ensureLayers(instance);
  geoJsonSource(instance, REPEATER_LAYER_IDS.sourceId)?.setData(repeaterFeatureCollection.value);
  geoJsonSource(instance, CHANNEL_LAYER_IDS.sourceId)?.setData(channelFeatureCollection.value);
  geoJsonSource(instance, CONTACT_LAYER_IDS.sourceId)?.setData(contactFeatureCollection.value);
  geoJsonSource(instance, STATION_SOURCE_ID)?.setData(stationFeatureCollection.value);
  geoJsonSource(instance, TRIP_SOURCE_ID)?.setData(tripFeatureCollection.value);
  geoJsonSource(instance, APRS_SOURCE_ID)?.setData(aprsFeatureCollection.value);
}

function fitVisible(instance: MapLibreMap): void {
  const pointFeatures = [
    ...repeaterFeatureCollection.value.features,
    ...channelFeatureCollection.value.features,
    ...contactFeatureCollection.value.features,
    ...stationFeatureCollection.value.features,
    ...aprsFeatureCollection.value.features,
  ];

  const bounds = channelMapBounds(pointFeatures);
  const box = new LngLatBounds();
  let hasExtent = false;

  if (bounds) {
    box.extend([bounds.minLongitude, bounds.minLatitude]);
    box.extend([bounds.maxLongitude, bounds.maxLatitude]);
    hasExtent = true;
  }

  for (const feature of tripFeatureCollection.value.features) {
    if (feature.geometry.type === 'LineString') {
      for (const coordinate of feature.geometry.coordinates) {
        box.extend(coordinate);
        hasExtent = true;
      }
    } else if (feature.geometry.type === 'Point') {
      box.extend(feature.geometry.coordinates);
      hasExtent = true;
    }
  }

  if (!hasExtent) {
    instance.easeTo({ center: [0, 15], zoom: 1.2, duration: 300 });
    return;
  }

  instance.fitBounds(box, { padding: 48, maxZoom: 11, duration: 300 });
}

function channelFromFeature(feature: MapGeoJSONFeature): SavedChannel | undefined {
  const id = feature.properties?.id;

  if (typeof id !== 'string') {
    return undefined;
  }

  return (
    repeaterRows.value.find((channel) => String(channel.id) === id) ??
    channelRows.value.find((channel) => String(channel.id) === id)
  );
}

function closeInspector(): void {
  inspectorModel.value = undefined;
  inspectorChannelId.value = undefined;
  inspectorQsoId.value = undefined;
  selectedAprsCallsign = undefined;
}

function openInspector(model: MapInspectorModel, options?: { channelId?: string; qsoId?: string; aprsCall?: string }): void {
  inspectorModel.value = model;
  inspectorChannelId.value = options?.channelId;
  inspectorQsoId.value = options?.qsoId;
  selectedAprsCallsign = options?.aprsCall;
}

function licenseForAddTarget(targetId: string) {
  const radio = radios.value.find((candidate) => candidate.id === targetId);

  return assessmentFor(choiceForRadio(radio));
}

async function confirmMapAddToRadio(payload: { sessionId: string; mode: 'all' | 'valid-only' }): Promise<void> {
  const target = addTargets.value.find((candidate) => candidate.id === payload.sessionId);

  if (!target?.ready || addToRadioChannels.value.length === 0) {
    return;
  }

  const channels = addToRadioChannels.value.map((channel) => mapInspectorChannelAsRadio(channel));
  const license = licenseForAddTarget(target.id);
  const rows = addToRadioValidationRows(
    channels,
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

  addToRadioPending.value = true;

  try {
    await addChannels(assignment.programmed, target.id);
    addToRadioOpen.value = false;
  } finally {
    addToRadioPending.value = false;
  }
}

async function onInspectorAction(action: MapInspectorAction): Promise<void> {
  if (action.id === 'close') {
    closeInspector();
    return;
  }

  const model = inspectorModel.value;

  if (!model) {
    return;
  }

  if (action.id === 'copy') {
    try {
      await navigator.clipboard.writeText(model.copyText);
    } catch {
      // Clipboard may be unavailable in some webviews.
    }

    return;
  }

  if (action.id === 'open-channels' && inspectorChannelId.value) {
    await router.push(mapPageChannelsDeepLink(inspectorChannelId.value));
    return;
  }

  if (action.id === 'open-log' && inspectorQsoId.value) {
    await router.push(mapPageLogDeepLink(inspectorQsoId.value));
    return;
  }

  if (action.id === 'edit-station') {
    await router.push('/preferences?section=stations');
    return;
  }

  if (action.id === 'add-to-radio' && inspectorChannelId.value) {
    const channel =
      repeaterRows.value.find((entry) => String(entry.id) === inspectorChannelId.value) ??
      channelRows.value.find((entry) => String(entry.id) === inspectorChannelId.value);

    if (!channel) {
      return;
    }

    addToRadioChannels.value = [channel];
    addToRadioOpen.value = true;
  }
}

function openTripInspector(groupName: string): void {
  openInspector(mapInspectorForTripLine(groupName));
}

function openTripStopInspector(
  stopLabel: string,
  stopCity: string | undefined,
  channelId: string | undefined,
  latitude: number,
  longitude: number,
): void {
  const channel = channelId
    ? (repeaterRows.value.find((entry) => String(entry.id) === channelId) ??
      channelRows.value.find((entry) => String(entry.id) === channelId))
    : undefined;

  openInspector(mapInspectorForTripStop(stopLabel, stopCity, channel, inspectorContext.value, latitude, longitude), {
    channelId,
  });
}

function openStationInspector(stationId: string, latitude: number, longitude: number): void {
  const station = stationById.value.get(stationId);

  if (!station) {
    return;
  }

  openInspector(mapInspectorForStation(station, inspectorContext.value, latitude, longitude));
}

function openAprsInspector(callsign: string): void {
  const station = aprsByCall.value.get(callsign);

  if (!station) {
    return;
  }

  openInspector(mapInspectorForAprs(station, inspectorContext.value), { aprsCall: callsign });
}

function onMapAprsBackgroundClick(event: MapLayerMouseEvent): void {
  if (!pageSettings.value.aprs) {
    return;
  }

  const instance = mapInstance();

  if (!instance) {
    return;
  }

  const layers = [APRS_CIRCLE_LAYER_ID, APRS_LABEL_LAYER_ID].filter((layerId) => instance.getLayer(layerId));

  if (layers.length === 0) {
    return;
  }

  const aprsHits = instance.queryRenderedFeatures(event.point, { layers }).length;

  if (!mapAprsDismissPopupOnBackgroundClick(aprsHits, selectedAprsCallsign)) {
    return;
  }

  closeInspector();
}

function openContactInspector(locationKey: string): void {
  const point = contactPointByKey.value.get(locationKey);

  if (!point) {
    return;
  }

  const feature = contactFeatureCollection.value.features.find(
    (entry) => entry.properties.locationKey === locationKey,
  );
  const precisionLabel = feature?.properties.precisionLabel ?? '';
  const sorted = [...point.qsos].sort((left, right) => left.theirCallsign.localeCompare(right.theirCallsign));
  const [primaryQso] = sorted;

  openInspector(mapInspectorForContact(point, precisionLabel, inspectorContext.value), {
    qsoId: sorted.length === 1 ? primaryQso?.id : undefined,
  });
}

function openChannelInspector(channel: SavedChannel, latitude: number, longitude: number): void {
  const feature =
    repeaterFeatureCollection.value.features.find((entry) => entry.properties.id === String(channel.id)) ??
    channelFeatureCollection.value.features.find((entry) => entry.properties.id === String(channel.id));

  openInspector(
    mapInspectorForChannel(channel, feature?.properties, inspectorContext.value, latitude, longitude),
    { channelId: String(channel.id) },
  );
}

function applyStyle(instance: MapLibreMap, style: string | typeof CHANNEL_MAP_EMPTY_STYLE): void {
  instance.setStyle(style);
  instance.once('style.load', () => {
    syncData(instance);
  });
}

function showEmptyStyle(instance: MapLibreMap): void {
  usingEmptyStyle.value = true;
  loadError.value = 'The map could not be loaded. Check your connection.';
  applyStyle(instance, CHANNEL_MAP_EMPTY_STYLE);
}

function bindPointer(instance: MapLibreMap): void {
  if (listenersBound) {
    return;
  }

  listenersBound = true;

  instance.on('moveend', () => {
    scheduleCameraSave(instance);
  });

  instance.on('mousemove', (event) => {
    if (usingEmptyStyle.value) {
      cursorReadout.value = '';
      return;
    }

    cursorReadout.value = formatMapCursorReadout(event.lngLat.lat, event.lngLat.lng);
  });

  instance.on('mouseout', () => {
    cursorReadout.value = '';
  });

  instance.on('click', (event) => {
    if (event.originalEvent.defaultPrevented) {
      return;
    }

    const hitLayers = [
      REPEATER_LAYER_IDS.unclusteredLayerId,
      CHANNEL_LAYER_IDS.unclusteredLayerId,
      CONTACT_LAYER_IDS.unclusteredLayerId,
      STATION_HOME_LAYER_ID,
      STATION_OTHER_LAYER_ID,
      TRIP_LINE_LAYER_ID,
      TRIP_STOP_LAYER_ID,
      APRS_CIRCLE_LAYER_ID,
      APRS_LABEL_LAYER_ID,
    ].filter((layerId) => instance.getLayer(layerId));

    if (hitLayers.length === 0) {
      closeInspector();
      return;
    }

    if (instance.queryRenderedFeatures(event.point, { layers: hitLayers }).length === 0) {
      closeInspector();
    }
  });

  instance.on('click', onMapAprsBackgroundClick);

  for (const ids of [REPEATER_LAYER_IDS, CHANNEL_LAYER_IDS, CONTACT_LAYER_IDS]) {
    instance.on('click', ids.clusterLayerId, (event) => {
      void (async () => {
        const feature = event.features?.[0];
        const clusterId = Number(feature?.properties?.cluster_id);
        const source = geoJsonSource(instance, ids.sourceId);

        if (feature === undefined || !Number.isInteger(clusterId) || !source) {
          return;
        }

        const coordinates = (feature.geometry as { coordinates?: [number, number] }).coordinates;

        if (!coordinates) {
          return;
        }

        try {
          const zoom = await source.getClusterExpansionZoom(clusterId);
          instance.easeTo({ center: coordinates, zoom });
        } catch {
          // Cluster went away between click and worker reply.
        }
      })();
    });

    instance.on('click', ids.unclusteredLayerId, (event) => {
      const feature = event.features?.[0];

      if (!feature) {
        return;
      }

      if (ids.sourceId === CONTACT_LAYER_IDS.sourceId) {
        const stationsHere = instance.queryRenderedFeatures(event.point, {
          layers: [STATION_HOME_LAYER_ID, STATION_OTHER_LAYER_ID],
        });

        if (stationsHere.length > 0) {
          return;
        }

        const locationKey = feature.properties?.locationKey;

        if (typeof locationKey !== 'string') {
          return;
        }

        openContactInspector(locationKey);
        return;
      }

      const channel = channelFromFeature(feature);

      if (!channel) {
        return;
      }

      const coordinates = (feature.geometry as { coordinates?: [number, number] }).coordinates;

      if (!coordinates) {
        return;
      }

      openChannelInspector(channel, coordinates[1], coordinates[0]);
    });

    for (const layerId of [ids.clusterLayerId, ids.unclusteredLayerId]) {
      instance.on('mouseenter', layerId, () => {
        instance.getCanvas().style.cursor = 'pointer';
      });

      instance.on('mouseleave', layerId, () => {
        instance.getCanvas().style.cursor = '';
      });
    }
  }

  for (const layerId of [STATION_HOME_LAYER_ID, STATION_OTHER_LAYER_ID]) {
    instance.on('click', layerId, (event) => {
      const id = event.features?.[0]?.properties?.id;

      if (typeof id !== 'string') {
        return;
      }

      const coordinates = (event.features?.[0]?.geometry as { coordinates?: [number, number] } | undefined)
        ?.coordinates;

      if (!coordinates) {
        return;
      }

      openStationInspector(id, coordinates[1], coordinates[0]);
    });

    instance.on('mouseenter', layerId, () => {
      instance.getCanvas().style.cursor = 'pointer';
    });

    instance.on('mouseleave', layerId, () => {
      instance.getCanvas().style.cursor = '';
    });
  }

  instance.on('click', TRIP_LINE_LAYER_ID, (event) => {
    const groupName = event.features?.[0]?.properties?.groupName;

    if (typeof groupName !== 'string') {
      return;
    }

    openTripInspector(groupName);
  });

  instance.on('mouseenter', TRIP_LINE_LAYER_ID, () => {
    instance.getCanvas().style.cursor = 'pointer';
  });

  instance.on('mouseleave', TRIP_LINE_LAYER_ID, () => {
    instance.getCanvas().style.cursor = '';
  });

  instance.on('click', TRIP_STOP_LAYER_ID, (event) => {
    const properties = event.features?.[0]?.properties;
    const stopLabel = properties?.stopLabel;
    const stopCity = properties?.stopCity;

    if (typeof stopLabel !== 'string') {
      return;
    }

    const channelId = properties?.channelId;
    const coordinates = (event.features?.[0]?.geometry as { coordinates?: [number, number] } | undefined)
      ?.coordinates;

    if (!coordinates) {
      return;
    }

    openTripStopInspector(
      stopLabel,
      typeof stopCity === 'string' ? stopCity : undefined,
      typeof channelId === 'string' ? channelId : undefined,
      coordinates[1],
      coordinates[0],
    );
  });

  instance.on('mouseenter', TRIP_STOP_LAYER_ID, () => {
    instance.getCanvas().style.cursor = 'pointer';
  });

  instance.on('mouseleave', TRIP_STOP_LAYER_ID, () => {
    instance.getCanvas().style.cursor = '';
  });

  bindAprsLayerPointer(instance, APRS_CIRCLE_LAYER_ID);
  bindAprsLayerPointer(instance, APRS_LABEL_LAYER_ID);
}

function onMapReady(instance: MapLibreMap): void {
  mapReady.value = true;
  syncData(instance);
  bindPointer(instance);

  if (useLandingFixture.value) {
    const markIdle = (): void => {
      mapLandingIdle.value = true;
    };

    if (instance.loaded()) {
      instance.once('idle', markIdle);
    } else {
      instance.once('load', () => {
        instance.once('idle', markIdle);
      });
    }
  }

  if (pageSettings.value.camera && !useLandingFixture.value) {
    restoreCamera(instance);
    return;
  }

  fitVisible(instance);
}

function onCanvasStyleLoad(instance: MapLibreMap): void {
  if (!mapReady.value) {
    return;
  }

  syncData(instance);
}

function onConnectivityChange(online: boolean, instance: MapLibreMap): void {
  if (!mapReady.value) {
    return;
  }

  if (!online) {
    showEmptyStyle(instance);
    return;
  }

  if (usingEmptyStyle.value) {
    usingEmptyStyle.value = false;
    loadError.value = undefined;
    applyStyle(instance, styleUrl.value);
    restoreCamera(instance);
  }
}

function onFitClick(): void {
  const instance = mapInstance();

  if (!instance) {
    return;
  }

  fitVisible(instance);
}

function onZoomIn(): void {
  mapInstance()?.zoomIn({ duration: 200 });
}

function onZoomOut(): void {
  mapInstance()?.zoomOut({ duration: 200 });
}

function onCenterHome(): void {
  const home = homeMapPoint.value;
  const instance = mapInstance();

  if (!home || !instance) {
    return;
  }

  instance.easeTo({
    center: [home.longitude, home.latitude],
    zoom: Math.max(instance.getZoom(), 9),
    duration: 300,
  });
}

function onSearchSelect(entry: MapSearchEntry): void {
  searchQuery.value = '';
  searchOpen.value = false;

  if (entry.layer !== 'grid') {
    pageSettings.value = {
      ...pageSettings.value,
      [entry.layer]: true,
    };
    persistSettings();
  }

  if (!entry.coordinate) {
    return;
  }

  const instance = mapInstance();

  if (!instance) {
    return;
  }

  instance.easeTo({ center: entry.coordinate, zoom: Math.max(instance.getZoom(), 10), duration: 300 });

  if (entry.kind === 'repeater' || entry.kind === 'channel') {
    const channel =
      repeaterRows.value.find((row) => String(row.id) === entry.id) ??
      channelRows.value.find((row) => String(row.id) === entry.id);

    if (channel) {
      openChannelInspector(channel, entry.coordinate[1], entry.coordinate[0]);
    }

    return;
  }

  if (entry.kind === 'contact') {
    openContactInspector(entry.id);
    return;
  }

  if (entry.kind === 'station') {
    openStationInspector(entry.id, entry.coordinate[1], entry.coordinate[0]);
    return;
  }

  if (entry.kind === 'aprs') {
    openAprsInspector(entry.id);
  }
}

function onMapKeydown(event: KeyboardEvent): void {
  const action = mapPageShortcutAction(event, { overlayOpen: inspectorOpen.value });

  if (action === 'focus-search') {
    event.preventDefault();
    mapQuickSearchRef.value?.focusInput();
    return;
  }

  if (action === 'close-inspector') {
    event.preventDefault();
    closeInspector();
  }
}

function onLayerToggle(key: MapPageLayerControlKey, enabled: boolean): void {
  pageSettings.value = {
    ...pageSettings.value,
    [key]: enabled,
  };
  persistSettings();

  if (!enabled) {
    closeInspector();
  }
}

function onResetLayers(): void {
  pageSettings.value = resetMapPageLayers(pageSettings.value);
  persistSettings();
  closeInspector();
}

const plottedRepeaterCount = computed(() =>
  pageSettings.value.repeaters ? repeaterFeatureCollection.value.features.length : 0,
);

const plottedChannelCount = computed(() =>
  pageSettings.value.channels ? channelFeatureCollection.value.features.length : 0,
);

const plottedContactCount = computed(() =>
  pageSettings.value.log ? mapPlottedContactCount(contactFeatureCollection.value.features) : 0,
);

const plottedTripStopCount = computed(() => {
  if (!pageSettings.value.trips) {
    return 0;
  }

  return tripFeatureCollection.value.features.filter((feature) => feature.geometry.type === 'Point').length;
});

const plottedStationCount = computed(() =>
  pageSettings.value.stations ? stationFeatureCollection.value.features.length : 0,
);

const plottedAprsCount = computed(() =>
  pageSettings.value.aprs ? aprsFeatureCollection.value.features.length : 0,
);

const totalPlottedCount = computed(() =>
  mapTotalPlottedCount({
    repeaters: plottedRepeaterCount.value,
    channels: plottedChannelCount.value,
    contacts: plottedContactCount.value,
    stations: plottedStationCount.value,
    aprs: plottedAprsCount.value,
    tripStops: plottedTripStopCount.value,
  }),
);

const pageSubtitle = computed(() => mapPlottedPillLabel(totalPlottedCount.value));

const layerPlottableCounts = computed(() =>
  mapLayerPlottableCounts({
    repeaters: repeaterRows.value.length,
    channels: channelRows.value.length,
    contacts: contactPoints.value.length,
    aprs: heardAprsStations.value.length,
    stations: mapStations.value.length,
    trips: storedGroups.value.length,
  }),
);

const notPlottedItemCount = computed(() =>
  mapNotPlottedItemCount({
    repeaterUnlocated: repeaterUnlocatedCount.value,
    channelUnlocated: channelUnlocatedCount.value,
    contactUnmapped: contactUnmappedCount.value,
    stationHomeUnlocated: mapStationHomeUnlocated(mapStations.value),
    stationOtherUnlocated: mapStationOtherUnlocatedCount(mapStations.value),
  }),
);

const notPlottedItems = computed(() =>
  mapNotPlottedItems({
    repeaterUnlocated: repeaterUnlocatedCount.value,
    channelUnlocated: channelUnlocatedCount.value,
    contactUnmapped: contactUnmappedCount.value,
    stationHomeUnlocated: mapStationHomeUnlocated(mapStations.value),
    stationOtherUnlocated: mapStationOtherUnlocatedCount(mapStations.value),
  }),
);

const storedTripCount = computed(() => storedGroups.value.filter((group) => isTripChannelGroup(group)).length);

const tripSelectorLabel = computed(() =>
  mapTripSelectorLabel(pageSettings.value.groupSelection, storedTripCount.value),
);

const activeLegendLayers = computed((): MapPageLayerControlKey[] =>
  MAP_PAGE_LAYER_CONTROLS.filter((control) => pageSettings.value[control.key]).map((control) => control.key),
);

const homeMapPoint = computed(() => {
  const home = mapStations.value.find((station) => station.id === HOME_STATION_ID);

  if (!home || typeof home.latitude !== 'number' || typeof home.longitude !== 'number') {
    return undefined;
  }

  return { latitude: home.latitude, longitude: home.longitude };
});

const searchIndex = computed(() =>
  buildMapSearchIndex({
    repeaters: repeaterRows.value,
    channels: channelRows.value,
    contactPoints: contactPoints.value,
    stations: mapStations.value,
    aprsStations: heardAprsStations.value,
  }),
);

const searchResults = computed(() => searchMap(searchIndex.value, searchQuery.value));

watch(searchQuery, (value) => {
  searchOpen.value = value.trim().length > 0;
});

const inspectorContext = computed(() => ({
  homePoint: homeMapPoint.value,
  distanceUnit: distanceUnit.value,
  timeDisplay: timeDisplay.value,
  aprsNowMs: aprsNowMs.value,
  antennas: mapAntennas.value,
}));

function flushCameraSave(): void {
  if (!cameraSaveTimer) {
    return;
  }

  clearTimeout(cameraSaveTimer);
  cameraSaveTimer = undefined;

  const instance = mapInstance();

  if (!instance || suppressCameraSave || !mapReady.value) {
    return;
  }

  const center = instance.getCenter();
  const zoom = instance.getZoom();

  pageSettings.value = {
    ...pageSettings.value,
    camera: {
      longitude: center.lng,
      latitude: center.lat,
      zoom,
    },
  };
  persistSettings();
}

onMounted(() => {
  aprsNowTimer = setInterval(() => {
    aprsNowMs.value = Date.now();
  }, 60_000);

  window.addEventListener('keydown', onMapKeydown);

  if (useMapFixture.value || useLandingFixture.value) {
    return;
  }

  if (libraryChannels.value.length === 0) {
    void refresh().catch(() => {
      // Browser dev without Tauri: fixture or empty library is fine.
    });
  }

  if (libraryQsos.value.length === 0) {
    void refreshStationLog().catch(() => {
      // Browser dev without Tauri: empty log is fine.
    });
  }
});

onBeforeUnmount(() => {
  if (aprsNowTimer !== undefined) {
    clearInterval(aprsNowTimer);
  }

  window.removeEventListener('keydown', onMapKeydown);
  flushCameraSave();
});

watch(styleUrl, (url) => {
  const instance = mapInstance();

  if (!instance || !mapReady.value || usingEmptyStyle.value || !url) {
    return;
  }

  applyStyle(instance, url);
});

watch(
  [repeaterFeatureCollection, channelFeatureCollection, contactFeatureCollection, stationFeatureCollection, tripFeatureCollection, aprsFeatureCollection],
  () => {
  const instance = mapInstance();

  if (!instance?.isStyleLoaded() || !geoJsonSource(instance, REPEATER_LAYER_IDS.sourceId)) {
    return;
  }

  syncData(instance);
  },
);

watch(usingEmptyStyle, () => {
  const instance = mapInstance();

  if (!instance?.isStyleLoaded()) {
    return;
  }

  ensureLayers(instance);
});
</script>

<template>
  <AppPage page="map" body="fill" :help="MAP_PAGE_HELP" class="v4-map-page">
    <template #badge>
      <span class="v4-page-subtitle-pill">{{ pageSubtitle }}</span>
      <MapNotPlottedPopover :item-count="notPlottedItemCount" :items="notPlottedItems" />
    </template>

    <template #secondary>
      <MapQuickSearch
        ref="mapQuickSearch"
        v-model="searchQuery"
        :results="searchResults"
        :open="searchOpen"
        @select="onSearchSelect"
      />
      <USelectMenu
        v-show="mapTripSelectorVisible(pageSettings.trips)"
        v-model="selectedGroupIds"
        :items="groupItems"
        value-key="id"
        multiple
        :placeholder="tripSelectorLabel"
        color="neutral"
        size="sm"
        class="min-w-48 max-w-xs"
        :disabled="groupItems.length === 0"
        :search-input="groupItems.length > 8"
        aria-label="Trip groups"
      />
    </template>

    <div class="flex h-full min-h-0 flex-col">
      <ContentToolbar background="canvas" class="v4-map-layer-toolbar" data-test="map-layer-toolbar">
        <MapLayerChips :settings="pageSettings" :counts="layerPlottableCounts" @toggle="onLayerToggle" />
        <template #end>
          <MapStyleMenu />
          <UButton color="neutral" variant="link" size="sm" label="Reset layers" @click="onResetLayers" />
        </template>
      </ContentToolbar>

      <section class="relative min-h-0 flex-1" aria-label="Map">
        <MapCanvas
          ref="mapCanvas"
          offline-fallback
          :navigation-control="false"
          attribution="compact"
          v-model:load-error="loadError"
          v-model:using-empty-style="usingEmptyStyle"
          class="h-full w-full overflow-hidden"
          @ready="onMapReady"
          @style-load="onCanvasStyleLoad"
          @connectivity-change="onConnectivityChange"
        />

        <MapControlRail
        class="pointer-events-none"
        :home-disabled="!homeMapPoint"
        @zoom-in="onZoomIn"
        @zoom-out="onZoomOut"
        @fit="onFitClick"
        @center-home="onCenterHome"
      >
        <template #style>
          <MapStyleMenu />
        </template>
      </MapControlRail>

      <div class="pointer-events-none absolute bottom-4 left-4 z-10">
        <MapLegendPill :active-layers="activeLegendLayers">
          <div v-if="repeaterLegend.length > 0" class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="font-medium text-muted">Repeaters</span>
            <span
              v-for="item in repeaterLegend"
              :key="`repeater-${item.band}`"
              class="inline-flex items-center gap-1.5 text-muted"
            >
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: item.color }" />
              {{ item.band }}
            </span>
          </div>
          <div v-if="channelLegend.length > 0" class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="font-medium text-muted">Channels</span>
            <span
              v-for="item in channelLegend"
              :key="`channel-${item.band}`"
              class="inline-flex items-center gap-1.5 text-muted"
            >
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: item.color }" />
              {{ item.band }}
            </span>
          </div>
          <div v-if="pageSettings.log && contactLegend.length > 0" class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="font-medium text-muted">Contacts</span>
            <span
              v-for="item in contactLegend"
              :key="`contact-${item.key}`"
              class="inline-flex items-center gap-1.5 text-muted"
            >
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: item.color }" />
              {{ item.label }}
            </span>
          </div>
          <p v-if="pageSettings.log" class="mb-2 text-muted">
            {{ MAP_QSO_GRID_CENTER_NOTE }}
          </p>
          <div v-if="pageSettings.stations" class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="font-medium text-muted">Stations</span>
            <span class="inline-flex items-center gap-1.5 text-muted">
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: STATION_PIN_COLOR }" />
              Home
            </span>
            <span class="inline-flex items-center gap-1.5 text-muted">
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: MAP_STATION_OTHER_PIN_COLOR }" />
              Other
            </span>
          </div>
          <p v-if="showTripCaption" class="mb-2 text-muted">
            {{ MAP_TRIP_LINE_CAPTION }}
          </p>
          <div v-if="pageSettings.aprs" class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="font-medium text-muted">APRS</span>
            <span class="inline-flex items-center gap-1.5 text-muted">
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: APRS_STATION_DIRECT_MARKER_COLOR }" />
              Direct
            </span>
            <span class="inline-flex items-center gap-1.5 text-muted">
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: APRS_STATION_DIGI_MARKER_COLOR }" />
              Digipeater
            </span>
            <span class="inline-flex items-center gap-1.5 text-muted">
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: APRS_STATION_SENT_MARKER_COLOR }" />
              Sent
            </span>
          </div>
        </MapLegendPill>
      </div>

      <MapFeatureInspector
        :model="inspectorModel"
        :open="inspectorOpen"
        @close="closeInspector"
        @action="onInspectorAction"
      />

      <MapCursorReadout v-model="cursorReadout" />

        <UAlert
          v-if="loadError"
          class="pointer-events-auto absolute left-4 top-4 z-10 max-w-[min(100%-6rem,28rem)]"
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Map unavailable"
        :description="loadError"
        />
      </section>
    </div>

    <AddToRadioDialog
      v-model:open="addToRadioOpen"
      :channels="addToRadioChannels.map((channel) => mapInspectorChannelAsRadio(channel))"
      :targets="addTargets"
      :pending="addToRadioPending"
      :license-for-target="licenseForAddTarget"
      @confirm="confirmMapAddToRadio"
    />
  </AppPage>
</template>
