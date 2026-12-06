<script setup lang="ts">
import {
  LngLatBounds,
  Popup,
  type GeoJSONSource,
  type LngLatLike,
  type Map as MapLibreMap,
  type MapGeoJSONFeature,
  type MapLayerMouseEvent,
} from 'maplibre-gl';
import {
  channelMapBandColor,
  channelMapBandColorExpression,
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
  mapAprsHeardStations,
  mapAprsPopupLines,
  storedLibraryGroups,
} from '~/utils/map-page-layers';
import {
  APRS_STATION_DIGI_MARKER_COLOR,
  APRS_STATION_DIRECT_MARKER_COLOR,
} from '~/utils/aprs-heard';
import {
  APRS_STATION_SENT_MARKER_COLOR,
  aprsStationCirclePaint,
  aprsStationLabelLayout,
  aprsStationLabelPaint,
} from '~/utils/aprs-map';
import type { AprsStation } from '~/utils/aprs-stations';
import { antennaTypeById } from '~/utils/antenna-types';
import { formatStationLocation, type RadioStation } from '~/utils/antenna-station';
import {
  MAP_PAGE_ALL_STORED_GROUPS,
  MAP_PAGE_LAYER_CONTROLS,
  mapLayerChipSwatch,
  mapTripSelectorVisible,
  nextMapPageGroupSelection,
  DEFAULT_MAP_PAGE_SETTINGS,
  readMapPageSettings,
  writeMapPageSettings,
  type MapPageLayerControlKey,
  type MapPageSettings,
} from '~/utils/map-page-settings';
import {
  QSL_MARKER_COLOR,
  qslStatusLabel,
  resolveMapStyleUrl,
  STATION_PIN_COLOR,
  stationLogMapPoints,
  type StationLogMapPoint,
} from '~/utils/station-log-map';
import type { SavedChannel } from '~/utils/saved-channels-db';
import { useLandingReady } from '~/composables/useLandingReady';
import {
  MAP_PAGE_HELP,
  mapNotPlottedBadge,
  mapNotPlottedItemCount,
  mapPageStatusLine,
} from '~/utils/map-page-status';

const MAP_CONTACT_POPUP_MAX_CALLS = 20;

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
const STATION_HOME_PIN_IMAGE_ID = 'map-page-station-home-pin';
const STATION_OTHER_PIN_IMAGE_ID = 'map-page-station-other-pin';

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

const heardAprsStations = computed(() => {
  if (fixture.value) {
    return fixture.value.aprsStations;
  }

  return mapAprsHeardStations(Object.values(aprsSnapshots.value).map((snapshot) => snapshot.stations));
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

let popup: Popup | undefined;
let aprsPopupCallsign: string | undefined;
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

function qslCircleColorExpression(): ['match', ...unknown[]] {
  return [
    'match',
    ['get', 'status'],
    'sent',
    QSL_MARKER_COLOR.sent,
    'received',
    QSL_MARKER_COLOR.received,
    'both',
    QSL_MARKER_COLOR.both,
    'mixed',
    QSL_MARKER_COLOR.mixed,
    QSL_MARKER_COLOR.none,
  ];
}

function stationPinImage(fillColor: string): ImageData | undefined {
  const displayWidth = 18;
  const displayHeight = 24;
  const pixelRatio = 2;
  const canvas = document.createElement('canvas');
  canvas.width = displayWidth * pixelRatio;
  canvas.height = displayHeight * pixelRatio;
  const context = canvas.getContext('2d');

  if (!context) {
    return undefined;
  }

  context.scale(pixelRatio, pixelRatio);
  context.beginPath();
  context.moveTo(9, 22);
  context.bezierCurveTo(9, 22, 2, 13, 2, 8);
  context.arc(9, 8, 7, Math.PI, 0);
  context.bezierCurveTo(16, 13, 9, 22, 9, 22);
  context.closePath();
  context.fillStyle = fillColor;
  context.fill();
  context.lineWidth = 1.25;
  context.strokeStyle = '#ffffff';
  context.stroke();
  context.beginPath();
  context.arc(9, 8, 2.4, 0, Math.PI * 2);
  context.fillStyle = '#ffffff';
  context.fill();

  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function ensureStationPinImages(instance: MapLibreMap): void {
  if (!instance.hasImage(STATION_HOME_PIN_IMAGE_ID)) {
    const homeImage = stationPinImage(STATION_PIN_COLOR);

    if (homeImage) {
      instance.addImage(STATION_HOME_PIN_IMAGE_ID, homeImage, { pixelRatio: 2 });
    }
  }

  if (!instance.hasImage(STATION_OTHER_PIN_IMAGE_ID)) {
    const otherImage = stationPinImage(MAP_STATION_OTHER_PIN_COLOR);

    if (otherImage) {
      instance.addImage(STATION_OTHER_PIN_IMAGE_ID, otherImage, { pixelRatio: 2 });
    }
  }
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
          'icon-image': STATION_OTHER_PIN_IMAGE_ID,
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
          'icon-image': STATION_OTHER_PIN_IMAGE_ID,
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
  ensureStationPinImages(instance);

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
        'icon-image': STATION_HOME_PIN_IMAGE_ID,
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
      type: 'circle',
      source: TRIP_SOURCE_ID,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-color': ['get', 'lineColor'],
        'circle-radius': 5,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.95,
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
      type: 'circle',
      source: ids.sourceId,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': qslCircleColorExpression(),
        'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 1, 6, 8, 14],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.95,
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
): void {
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
      type: 'circle',
      source: ids.sourceId,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': channelMapBandColorExpression(),
        'circle-radius': 7,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.95,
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
  openAprsPopup(callsign, event.lngLat);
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
      type: 'circle',
      source: APRS_SOURCE_ID,
      paint: aprsStationCirclePaint(),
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

function ensureLayers(instance: MapLibreMap): void {
  const showSymbols = !usingEmptyStyle.value;

  ensureClusterLayers(instance, REPEATER_LAYER_IDS, repeaterFeatureCollection.value, showSymbols);
  ensureClusterLayers(instance, CHANNEL_LAYER_IDS, channelFeatureCollection.value, showSymbols);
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

function setPopup(next: Popup | undefined, openAprsCallsign?: string): void {
  popup?.remove();
  popup = next;
  aprsPopupCallsign = next ? openAprsCallsign : undefined;
  mapCanvas.value?.registerPopup(popup);
}

function openTripPopup(groupName: string, lngLat: LngLatLike): void {
  const instance = mapInstance();

  if (!instance) {
    return;
  }

  const root = document.createElement('div');
  root.style.color = '#0f172a';

  const title = document.createElement('div');
  title.style.fontWeight = '600';
  title.textContent = groupName;
  root.append(title);

  const caption = document.createElement('div');
  caption.textContent = MAP_TRIP_LINE_CAPTION;
  root.append(caption);

  setPopup(
    new Popup({ closeButton: true, maxWidth: '280px' }).setLngLat(lngLat).setDOMContent(root).addTo(instance),
  );
}

function openTripStopPopup(stopLabel: string, stopCity: string | undefined, lngLat: LngLatLike): void {
  const instance = mapInstance();

  if (!instance) {
    return;
  }

  const root = document.createElement('div');
  root.style.color = '#0f172a';

  const title = document.createElement('div');
  title.style.fontWeight = '600';
  title.textContent = stopLabel;
  root.append(title);

  if (stopCity) {
    const city = document.createElement('div');
    city.textContent = stopCity;
    root.append(city);
  }

  setPopup(
    new Popup({ closeButton: true, maxWidth: '280px' }).setLngLat(lngLat).setDOMContent(root).addTo(instance),
  );
}

function openStationPopup(stationId: string, lngLat: LngLatLike): void {
  const instance = mapInstance();
  const station = stationById.value.get(stationId);

  if (!instance || !station) {
    return;
  }

  const root = document.createElement('div');
  root.style.color = '#0f172a';

  const title = document.createElement('div');
  title.style.fontWeight = '600';
  title.textContent = station.nickname;
  root.append(title);

  const place = document.createElement('div');
  place.textContent = formatStationLocation(station);
  root.append(place);

  const antennas = mapStationAntennas(station.id, mapAntennas.value);

  if (antennas.length === 0) {
    const empty = document.createElement('div');
    empty.textContent = 'No antennas at this station.';
    root.append(empty);
  } else {
    const list = document.createElement('ul');
    list.style.margin = '0.35rem 0 0';
    list.style.paddingLeft = '1.1rem';

    for (const antenna of antennas) {
      const type = antennaTypeById(antenna.typeId);
      const label = antenna.nickname.trim() || type?.label || 'Antenna';
      const item = document.createElement('li');
      item.textContent = type ? `${label} · ${type.label}` : label;
      list.append(item);
    }

    root.append(list);
  }

  setPopup(new Popup({ closeButton: true, maxWidth: '280px' }).setLngLat(lngLat).setDOMContent(root).addTo(instance));
}

function openAprsPopup(callsign: string, lngLat: LngLatLike): void {
  const instance = mapInstance();
  const station = aprsByCall.value.get(callsign);

  if (!instance || !station) {
    return;
  }

  const root = document.createElement('div');
  root.style.color = '#0f172a';

  const lines = mapAprsPopupLines(
    {
      callsign: station.callsign,
      lastHeardAt: station.lastHeardAt,
      comment: station.comment?.value,
    },
    station,
    aprsNowMs.value,
  );

  for (const [index, line] of lines.entries()) {
    const row = document.createElement('div');

    if (index === 0) {
      row.style.fontWeight = '600';
    }

    row.textContent = line;
    root.append(row);
  }

  setPopup(
    new Popup({ closeButton: true, maxWidth: '280px' }).setLngLat(lngLat).setDOMContent(root).addTo(instance),
    callsign,
  );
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

  if (!mapAprsDismissPopupOnBackgroundClick(aprsHits, aprsPopupCallsign)) {
    return;
  }

  setPopup(undefined);
}

function contactPopupTitle(point: StationLogMapPoint): string {
  if (point.grid) {
    return point.grid;
  }

  const [first] = point.qsos;

  return first?.theirCallsign ?? 'Contact';
}

function openContactPopup(locationKey: string, lngLat: LngLatLike): void {
  const instance = mapInstance();
  const point = contactPointByKey.value.get(locationKey);

  if (!instance || !point) {
    return;
  }

  const feature = contactFeatureCollection.value.features.find(
    (entry) => entry.properties.locationKey === locationKey,
  );
  const precisionLabel = feature?.properties.precisionLabel ?? '';

  const root = document.createElement('div');
  root.style.color = '#0f172a';

  const title = document.createElement('div');
  title.style.fontWeight = '600';
  title.textContent = contactPopupTitle(point);
  root.append(title);

  if (precisionLabel) {
    const precision = document.createElement('div');
    precision.textContent = precisionLabel;
    root.append(precision);
  }

  const status = document.createElement('div');
  status.textContent = qslStatusLabel(point.status);
  root.append(status);

  const sorted = [...point.qsos].sort((left, right) =>
    left.theirCallsign.localeCompare(right.theirCallsign),
  );
  const shown = sorted.slice(0, MAP_CONTACT_POPUP_MAX_CALLS);
  const remaining = sorted.length - shown.length;

  const list = document.createElement('ul');
  list.style.margin = '0.35rem 0 0';
  list.style.paddingLeft = '1.1rem';

  for (const qso of shown) {
    const item = document.createElement('li');
    item.textContent = qso.theirCallsign;
    list.append(item);
  }

  root.append(list);

  if (remaining > 0) {
    const more = document.createElement('div');
    more.textContent = `and ${remaining} more`;
    root.append(more);
  }

  setPopup(
    new Popup({ closeButton: true, maxWidth: '280px' }).setLngLat(lngLat).setDOMContent(root).addTo(instance),
  );
}

function openChannelPopup(channel: SavedChannel, lngLat: LngLatLike): void {
  const instance = mapInstance();

  if (!instance) {
    return;
  }

  const feature =
    repeaterFeatureCollection.value.features.find((entry) => entry.properties.id === String(channel.id)) ??
    channelFeatureCollection.value.features.find((entry) => entry.properties.id === String(channel.id));
  const properties = feature?.properties;

  const root = document.createElement('div');
  root.style.color = '#0f172a';

  const title = document.createElement('div');
  title.style.fontWeight = '600';
  title.textContent = channel.callsign || channel.name || 'Channel';
  root.append(title);

  if (channel.callsign && channel.name) {
    const name = document.createElement('div');
    name.textContent = channel.name;
    root.append(name);
  }

  if (properties) {
    const frequency = document.createElement('div');
    frequency.textContent = `TX ${properties.transmitLabel} · RX ${properties.receiveLabel}`;
    root.append(frequency);

    const toneParts: string[] = [];

    if (properties.transmitToneLabel) {
      toneParts.push(`TX ${properties.transmitToneLabel}`);
    }

    if (properties.receiveToneLabel) {
      toneParts.push(`RX ${properties.receiveToneLabel}`);
    }

    if (toneParts.length > 0) {
      const tones = document.createElement('div');
      tones.textContent = toneParts.join(' · ');
      root.append(tones);
    }

    const location = document.createElement('div');
    location.textContent = properties.locationLabel;
    root.append(location);
  }

  setPopup(
    new Popup({ closeButton: true, maxWidth: '280px' }).setLngLat(lngLat).setDOMContent(root).addTo(instance),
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

        openContactPopup(locationKey, event.lngLat);
        return;
      }

      const channel = channelFromFeature(feature);

      if (!channel) {
        return;
      }

      openChannelPopup(channel, event.lngLat);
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

      openStationPopup(id, event.lngLat);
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

    openTripPopup(groupName, event.lngLat);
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

    openTripStopPopup(stopLabel, typeof stopCity === 'string' ? stopCity : undefined, event.lngLat);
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

function onLayerToggle(key: MapPageLayerControlKey, enabled: boolean): void {
  pageSettings.value = {
    ...pageSettings.value,
    [key]: enabled,
  };
  persistSettings();
}

const plottedRepeaterCount = computed(() =>
  pageSettings.value.repeaters ? repeaterFeatureCollection.value.features.length : 0,
);

const plottedChannelCount = computed(() =>
  pageSettings.value.channels ? channelFeatureCollection.value.features.length : 0,
);

const plottedContactCount = computed(() =>
  pageSettings.value.log ? contactFeatureCollection.value.features.length : 0,
);

const pageSubtitle = computed(() =>
  mapPageStatusLine(plottedRepeaterCount.value, plottedChannelCount.value, plottedContactCount.value),
);

const notPlottedMessages = computed(() =>
  [
    stationHomeUnlocatedMessage.value,
    stationOtherUnlocatedMessage.value,
    tripNeedsStartMessage.value,
    repeaterUnlocatedMessage.value,
    channelUnlocatedMessage.value,
    contactUnmappedMessage.value,
  ].filter((message): message is string => Boolean(message)),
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

const notPlottedHeaderBadge = computed(() =>
  mapNotPlottedBadge(notPlottedMessages.value, notPlottedItemCount.value),
);

const layerChipFocusIndex = ref(0);

function onLayerChipFocus(index: number): void {
  layerChipFocusIndex.value = index;
}

function onLayerToolbarKeydown(event: KeyboardEvent): void {
  const count = MAP_PAGE_LAYER_CONTROLS.length;

  if (count === 0) {
    return;
  }

  let next = layerChipFocusIndex.value;

  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    next = (next + 1) % count;
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    next = (next - 1 + count) % count;
  } else {
    return;
  }

  event.preventDefault();
  layerChipFocusIndex.value = next;
  layerChipButtonRef.value?.[next]?.focus();
}

const layerChipButtonRef = useTemplateRef<HTMLButtonElement[]>('layerChipButton');

const legendCollapsed = ref(true);

onMounted(() => {
  legendCollapsed.value = window.innerWidth <= 900;
});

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
  <AppPage
    page="map"
    body="fill"
    :subtitle="pageSubtitle"
    :help="MAP_PAGE_HELP"
    :badge="notPlottedHeaderBadge"
  >
    <template #secondary="{ compact }">
      <UButton
        :label="compact ? undefined : 'Fit'"
        color="neutral"
        variant="outline"
        size="md"
        icon="i-lucide-scan"
        aria-label="Fit map to data"
        @click="onFitClick"
      />
    </template>

    <div class="flex h-full min-h-0 flex-col">
      <ContentToolbar background="canvas" data-test="map-layer-toolbar">
        <div
          role="toolbar"
          aria-label="Map layers"
          class="flex flex-wrap items-center gap-1"
          @keydown="onLayerToolbarKeydown"
        >
          <UButton
            v-for="(control, index) in MAP_PAGE_LAYER_CONTROLS"
            :key="control.key"
            ref="layerChipButton"
            color="neutral"
            size="sm"
            :variant="pageSettings[control.key] ? 'soft' : 'outline'"
            :label="control.label"
            :aria-pressed="pageSettings[control.key]"
            :tabindex="layerChipFocusIndex === index ? 0 : -1"
            @focus="onLayerChipFocus(index)"
            @click="onLayerToggle(control.key, !pageSettings[control.key])"
          >
            <template #leading>
              <span
                class="map-page__swatch size-2.5 shrink-0 rounded-sm ring-1 ring-default"
                :style="{ backgroundColor: mapLayerChipSwatch(control.key) }"
                aria-hidden="true"
              />
            </template>
          </UButton>
        </div>
        <template #end>
          <USelectMenu
            v-show="mapTripSelectorVisible(pageSettings.trips)"
            v-model="selectedGroupIds"
            :items="groupItems"
            value-key="id"
            multiple
            placeholder="Library groups"
            color="neutral"
            class="min-w-48 w-full sm:max-w-md"
            :disabled="groupItems.length === 0"
            :search-input="groupItems.length > 8"
          />
        </template>
      </ContentToolbar>

      <section class="relative min-h-0 flex-1" aria-label="Map">
        <MapCanvas
          ref="mapCanvas"
          offline-fallback
          v-model:load-error="loadError"
          v-model:using-empty-style="usingEmptyStyle"
          class="absolute inset-0 overflow-hidden"
          @ready="onMapReady"
          @style-load="onCanvasStyleLoad"
          @connectivity-change="onConnectivityChange"
        />

        <UAlert
          v-if="loadError"
          class="absolute left-4 top-4 z-10 max-w-[min(100%-6rem,28rem)]"
          color="warning"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Map unavailable"
          :description="loadError"
        />

        <div class="pointer-events-none absolute bottom-4 left-4 z-10 max-h-[40%] max-w-[min(100%-2rem,28rem)]">
          <div
            class="pointer-events-auto flex max-h-full flex-col overflow-hidden rounded-lg border border-default bg-default/95 shadow-sm backdrop-blur-sm"
          >
            <button
              type="button"
              class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium text-highlighted"
              :aria-expanded="!legendCollapsed"
              @click="legendCollapsed = !legendCollapsed"
            >
              Legend
              <UIcon :name="legendCollapsed ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-4 shrink-0 text-muted" aria-hidden="true" />
            </button>
            <div
              v-show="!legendCollapsed"
              class="flex max-h-full flex-col gap-2 overflow-y-auto border-t border-default px-3 py-2"
            >
              <div v-if="repeaterLegend.length > 0" class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="text-xs font-medium text-muted">Repeaters</span>
                <span
                  v-for="item in repeaterLegend"
                  :key="`repeater-${item.band}`"
                  class="inline-flex items-center gap-1.5 text-xs text-muted"
                >
                  <span class="map-page__swatch" :style="{ backgroundColor: item.color }" />
                  {{ item.band }}
                </span>
              </div>

              <div v-if="channelLegend.length > 0" class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="text-xs font-medium text-muted">Channels</span>
                <span
                  v-for="item in channelLegend"
                  :key="`channel-${item.band}`"
                  class="inline-flex items-center gap-1.5 text-xs text-muted"
                >
                  <span class="map-page__swatch" :style="{ backgroundColor: item.color }" />
                  {{ item.band }}
                </span>
              </div>

              <div v-if="pageSettings.log && contactLegend.length > 0" class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="text-xs font-medium text-muted">Contacts</span>
                <span
                  v-for="item in contactLegend"
                  :key="`contact-${item.key}`"
                  class="inline-flex items-center gap-1.5 text-xs text-muted"
                >
                  <span class="map-page__swatch" :style="{ backgroundColor: item.color }" />
                  {{ item.label }}
                </span>
              </div>

              <p v-if="pageSettings.log" class="text-xs text-muted">
                {{ MAP_QSO_GRID_CENTER_NOTE }}
              </p>

              <div v-if="pageSettings.stations" class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="text-xs font-medium text-muted">Stations</span>
                <span class="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span
                    class="map-page__swatch map-page__swatch--pin"
                    :style="{ backgroundColor: STATION_PIN_COLOR }"
                  />
                  Home
                </span>
                <span class="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span
                    class="map-page__swatch map-page__swatch--pin"
                    :style="{ backgroundColor: MAP_STATION_OTHER_PIN_COLOR }"
                  />
                  Other stations
                </span>
              </div>

              <p v-if="showTripCaption" class="text-xs text-muted">
                {{ MAP_TRIP_LINE_CAPTION }}
              </p>

              <div v-if="pageSettings.aprs" class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="text-xs font-medium text-muted">APRS</span>
                <span class="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span class="map-page__swatch" :style="{ backgroundColor: APRS_STATION_DIRECT_MARKER_COLOR }" />
                  Direct
                </span>
                <span class="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span class="map-page__swatch" :style="{ backgroundColor: APRS_STATION_DIGI_MARKER_COLOR }" />
                  Via digipeater
                </span>
                <span class="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span class="map-page__swatch" :style="{ backgroundColor: APRS_STATION_SENT_MARKER_COLOR }" />
                  Sent
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </AppPage>
</template>

<style scoped>
.map-page__swatch {
  width: 0.625rem;
  height: 0.625rem;
  border-radius: 9999px;
}

.map-page__swatch--pin {
  width: 0.45rem;
  height: 0.55rem;
  border-radius: 50% 50% 50% 0;
  transform: rotate(-45deg);
}
</style>
