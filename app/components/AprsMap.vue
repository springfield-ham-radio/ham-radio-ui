<script setup lang="ts">
import {
  LngLatBounds,
  Popup,
  type GeoJSONSource,
  type Map as MapLibreMap,
  type MapLayerMouseEvent,
  type MapLibreEvent,
} from 'maplibre-gl';
import {
  aprsMapBounds,
  aprsMapClickResult,
  aprsMapFeatures,
  ensureAprsMapMarkerImages,
  aprsMapMarkerOutlineColor,
  aprsMapOwnBeaconFeature,
  aprsMapPopupLines,
  aprsOwnBeaconAmberRingPaint,
  aprsOwnBeaconFillPaint,
  aprsOwnBeaconThemeOutlinePaint,
  aprsStationMarkerSymbolLayout,
  aprsStationMarkerSymbolPaint,
  aprsStationSelectedHaloPaint,
  APRS_MAP_LABEL_PILL_FILTER,
  APRS_MAP_LABEL_PLAIN_FILTER,
  aprsStationLabelLayout,
  aprsStationLabelPaint,
  aprsStationLabelPillLayout,
  aprsStationLabelPillPaint,
  type AprsMapLabelResolver,
  type AprsMapOwnBeaconPosition,
} from '~/utils/aprs-map';
import { callsignNameHoverLine } from '~/utils/callsign-names-display';
import { useCallsignNames } from '~/composables/useCallsignNames';
import type { AprsStation } from '~/utils/aprs-stations';
import { landingFixtureActiveOnClient } from '~/utils/landing-fixture-guard';

const SOURCE_ID = 'aprs-stations';
const HALO_ID = 'aprs-stations-selected-halo';
const MARKER_ID = 'aprs-stations-marker';
const LABEL_ID = 'aprs-stations-label';
const LABEL_PILL_ID = 'aprs-stations-label-pill';
const OWN_SOURCE_ID = 'aprs-own-beacon';
const OWN_FILL_ID = 'aprs-own-beacon-fill';
const OWN_AMBER_ID = 'aprs-own-beacon-amber';
const OWN_OUTLINE_ID = 'aprs-own-beacon-outline';
const OWN_LABEL_ID = 'aprs-own-beacon-label';

const props = defineProps<{
  stations: AprsStation[];
  selectedCall?: string;
  detailsCall?: string;
  ownBeacon?: AprsMapOwnBeaconPosition;
  nowMs?: number;
}>();

const emit = defineEmits<{
  select: [callsign: string];
  dismiss: [];
}>();

const mapCanvas = useTemplateRef('mapCanvas');
const colorMode = useColorMode();
const markerOutlineColor = computed(() => aprsMapMarkerOutlineColor(colorMode.value !== 'light'));
const { settings: timeDisplay } = useTimeDisplay();
const { settings: callsignSettings, entryFor, requestVisible } = useCallsignNames();
const heardNowMs = computed(() => props.nowMs ?? Date.now());

const mapLabelResolver = computed((): AprsMapLabelResolver | undefined => {
  if (!callsignSettings.value.enabled || !callsignSettings.value.mapLabels) {
    return undefined;
  }

  return (station) => {
    const entry = entryFor(station.callsign);
    const name = entry?.name?.trim();

    if (!name) {
      return undefined;
    }

    return { operatorName: name, operatorKind: entry?.kind };
  };
});

const collection = computed(() =>
  aprsMapFeatures(props.stations, props.selectedCall, heardNowMs.value, mapLabelResolver.value),
);

watch(
  () => props.stations.map((station) => station.callsign),
  (calls) => {
    requestVisible(calls);
  },
  { immediate: true },
);
const ownCollection = computed(() => {
  const feature = aprsMapOwnBeaconFeature(props.ownBeacon);

  return {
    type: 'FeatureCollection' as const,
    features: feature ? [feature] : [],
  };
});
const mappableCount = computed(() => collection.value.features.length + ownCollection.value.features.length);
const popupKey = computed(() => {
  const station = props.stations.find((entry) => entry.callsign === props.detailsCall);

  if (!station?.position) {
    return '';
  }

  return [
    station.callsign,
    station.position.value.label,
    station.position.heardAt,
    station.comment?.value ?? '',
    station.positionComment?.value ?? '',
    station.lastHeardAt,
    timeDisplay.value.zone,
    timeDisplay.value.clock,
  ].join('|');
});

let popup: Popup | undefined;
let popupCallsign: string | undefined;
let suppressPopupCloseEmit = false;
let userMoved = false;
let didInitialFit = false;
let listenersBound = false;
const landingAprsMapIdle = useState('landing-aprs-map-idle', () => false);

function signalLandingScreenshotReady(instance: MapLibreMap): void {
  if (!landingFixtureActiveOnClient()) {
    return;
  }

  const mark = (): void => {
    if (mappableCount.value >= 4 && instance.areTilesLoaded()) {
      landingAprsMapIdle.value = true;
    }
  };

  if (instance.isStyleLoaded()) {
    instance.once('idle', mark);
    return;
  }

  instance.once('load', () => {
    instance.once('idle', mark);
  });
}

function mapInstance(): MapLibreMap | undefined {
  return mapCanvas.value?.map;
}

function geoJsonSource(instance: MapLibreMap, sourceId = SOURCE_ID): GeoJSONSource | undefined {
  const source = instance.getSource(sourceId);

  if (!source || source.type !== 'geojson') {
    return undefined;
  }

  return source;
}

function ensureLayers(instance: MapLibreMap): void {
  if (!instance.getSource(SOURCE_ID)) {
    instance.addSource(SOURCE_ID, {
      type: 'geojson',
      data: collection.value,
    });
  }

  if (!instance.getLayer(HALO_ID)) {
    instance.addLayer({
      id: HALO_ID,
      type: 'circle',
      source: SOURCE_ID,
      paint: aprsStationSelectedHaloPaint(),
    });
  }

  if (!instance.getLayer(MARKER_ID)) {
    instance.addLayer({
      id: MARKER_ID,
      type: 'symbol',
      source: SOURCE_ID,
      layout: aprsStationMarkerSymbolLayout(),
      paint: aprsStationMarkerSymbolPaint(markerOutlineColor.value),
    });
  }

  if (!instance.getLayer(LABEL_ID)) {
    instance.addLayer({
      id: LABEL_ID,
      type: 'symbol',
      source: SOURCE_ID,
      filter: APRS_MAP_LABEL_PLAIN_FILTER,
      layout: aprsStationLabelLayout(),
      paint: aprsStationLabelPaint(),
    });
  }

  if (!instance.getLayer(LABEL_PILL_ID)) {
    instance.addLayer({
      id: LABEL_PILL_ID,
      type: 'symbol',
      source: SOURCE_ID,
      filter: APRS_MAP_LABEL_PILL_FILTER,
      layout: aprsStationLabelPillLayout(),
      paint: aprsStationLabelPillPaint(),
    });
  }
}

function ensureOwnLayers(instance: MapLibreMap): void {
  if (!instance.getSource(OWN_SOURCE_ID)) {
    instance.addSource(OWN_SOURCE_ID, {
      type: 'geojson',
      data: ownCollection.value,
    });
  }

  if (!instance.getLayer(OWN_FILL_ID)) {
    instance.addLayer({
      id: OWN_FILL_ID,
      type: 'circle',
      source: OWN_SOURCE_ID,
      paint: aprsOwnBeaconFillPaint(),
    });
  }

  if (!instance.getLayer(OWN_AMBER_ID)) {
    instance.addLayer({
      id: OWN_AMBER_ID,
      type: 'circle',
      source: OWN_SOURCE_ID,
      paint: aprsOwnBeaconAmberRingPaint(),
    });
  }

  if (!instance.getLayer(OWN_OUTLINE_ID)) {
    instance.addLayer({
      id: OWN_OUTLINE_ID,
      type: 'circle',
      source: OWN_SOURCE_ID,
      paint: aprsOwnBeaconThemeOutlinePaint(markerOutlineColor.value),
    });
  }

  if (!instance.getLayer(OWN_LABEL_ID)) {
    instance.addLayer({
      id: OWN_LABEL_ID,
      type: 'symbol',
      source: OWN_SOURCE_ID,
      layout: aprsStationLabelLayout(),
      paint: aprsStationLabelPaint(),
    });
  }
}

/** Style changes drop images, so this runs before the shape layers on every style load. */
function ensureMarkerImages(instance: MapLibreMap): void {
  ensureAprsMapMarkerImages(instance);
}

function syncHeardStationPaint(instance: MapLibreMap): void {
  const outline = markerOutlineColor.value;
  const markerPaint = aprsStationMarkerSymbolPaint(outline);

  if (instance.getLayer(MARKER_ID)) {
    for (const [key, value] of Object.entries(markerPaint)) {
      instance.setPaintProperty(MARKER_ID, key, value);
    }
  }

  if (instance.getLayer(OWN_OUTLINE_ID)) {
    instance.setPaintProperty(OWN_OUTLINE_ID, 'circle-stroke-color', outline);
  }
}

function setData(instance: MapLibreMap): void {
  ensureMarkerImages(instance);
  ensureLayers(instance);
  ensureOwnLayers(instance);
  geoJsonSource(instance)?.setData(collection.value);
  geoJsonSource(instance, OWN_SOURCE_ID)?.setData(ownCollection.value);
}

function fitStations(instance: MapLibreMap): void {
  const bounds = aprsMapBounds(collection.value, props.ownBeacon);

  if (!bounds) {
    return;
  }

  didInitialFit = true;
  instance.fitBounds(
    new LngLatBounds([bounds.minLongitude, bounds.minLatitude], [bounds.maxLongitude, bounds.maxLatitude]),
    { padding: 56, maxZoom: 12, duration: 300 },
  );
}

function buildPopupContent(station: AprsStation): HTMLDivElement {
  const root = document.createElement('div');
  root.style.color = '#0f172a';
  root.style.fontSize = '12px';
  root.style.lineHeight = '1.4';

  const entry = entryFor(station.callsign);
  const operatorName = callsignSettings.value.enabled ? entry?.name?.trim() : undefined;
  const operatorLine = operatorName
    ? callsignNameHoverLine(operatorName, entry?.city, entry?.state)
    : undefined;

  for (const [index, line] of aprsMapPopupLines(station, timeDisplay.value, heardNowMs.value, undefined, operatorLine).entries()) {
    const row = document.createElement('div');

    if (index === 0) {
      row.style.fontWeight = '600';
    }

    row.textContent = line.text;

    if (line.title) {
      row.title = line.title;
    }

    root.append(row);
  }

  return root;
}

function closePopup(): void {
  if (popup) {
    suppressPopupCloseEmit = true;
    popup.remove();
    suppressPopupCloseEmit = false;
  }

  popup = undefined;
  popupCallsign = undefined;
  mapCanvas.value?.registerPopup(undefined);
}

function syncPopup(instance: MapLibreMap): void {
  const callsign = props.detailsCall;
  const station = callsign ? props.stations.find((entry) => entry.callsign === callsign) : undefined;
  const feature = callsign
    ? collection.value.features.find((entry) => entry.properties.callsign === callsign)
    : undefined;

  if (!station || !feature || !callsign) {
    closePopup();
    return;
  }

  const coordinates = feature.geometry.coordinates;

  const reanchor = (): void => {
    popup?.setLngLat(coordinates);
  };

  if (popup && popupCallsign === callsign) {
    popup.setDOMContent(buildPopupContent(station));
    reanchor();
    instance.once('idle', reanchor);
    return;
  }

  closePopup();
  popupCallsign = callsign;
  popup = new Popup({ closeButton: true, closeOnClick: false, maxWidth: '280px', offset: 16 })
    .setLngLat(coordinates)
    .setDOMContent(buildPopupContent(station))
    .addTo(instance);

  popup.on('close', () => {
    if (suppressPopupCloseEmit) {
      return;
    }

    popup = undefined;
    popupCallsign = undefined;
    mapCanvas.value?.registerPopup(undefined);
    emit('dismiss');
  });

  mapCanvas.value?.registerPopup(popup);
  instance.once('idle', reanchor);
}

function syncPopupWhenDetailsChange(instance: MapLibreMap): void {
  const attempt = (): void => {
    try {
      syncPopup(instance);
    } catch {
      instance.once('idle', attempt);
    }
  };

  attempt();

  if (instance.isStyleLoaded() === false) {
    instance.once('idle', attempt);
  }
}

function onMoveStart(event: MapLibreEvent): void {
  if (event.originalEvent) {
    userMoved = true;
  }
}

function onMapClick(event: MapLayerMouseEvent): void {
  const instance = mapInstance();

  if (!instance) {
    return;
  }

  const heardHits = instance.queryRenderedFeatures(event.point, {
    layers: [HALO_ID, MARKER_ID, LABEL_ID, LABEL_PILL_ID],
  });
  const ownHits = instance.queryRenderedFeatures(event.point, {
    layers: [OWN_FILL_ID, OWN_AMBER_ID, OWN_OUTLINE_ID, OWN_LABEL_ID],
  });
  const heardCallsign = heardHits[0]?.properties?.callsign;
  const click = aprsMapClickResult({
    heardCallsign: typeof heardCallsign === 'string' ? heardCallsign : undefined,
    ownBeaconHit: ownHits.length > 0,
  });

  if (click.kind === 'select') {
    event.originalEvent?.stopPropagation();
    emit('select', click.callsign);
    return;
  }

  if (click.kind === 'dismiss') {
    emit('dismiss');
  }
}

function onPointerEnter(): void {
  const instance = mapInstance();

  if (instance) {
    instance.getCanvas().style.cursor = 'pointer';
  }
}

function onPointerLeave(): void {
  const instance = mapInstance();

  if (instance) {
    instance.getCanvas().style.cursor = '';
  }
}

function unbindPointer(instance: MapLibreMap): void {
  instance.off('movestart', onMoveStart);
  instance.off('click', onMapClick);

  for (const layerId of [
    HALO_ID,
    MARKER_ID,
    LABEL_ID,
    LABEL_PILL_ID,
    OWN_FILL_ID,
    OWN_AMBER_ID,
    OWN_OUTLINE_ID,
    OWN_LABEL_ID,
  ]) {
    instance.off('mouseenter', layerId, onPointerEnter);
    instance.off('mouseleave', layerId, onPointerLeave);
  }

  listenersBound = false;
}

function onWindowKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || !props.detailsCall) {
    return;
  }

  const target = event.target;

  if (target instanceof HTMLElement) {
    const tag = target.tagName;

    if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) {
      return;
    }
  }

  emit('dismiss');
}

function bindPointer(instance: MapLibreMap): void {
  unbindPointer(instance);

  instance.on('movestart', onMoveStart);
  instance.on('click', onMapClick);

  for (const layerId of [
    HALO_ID,
    MARKER_ID,
    LABEL_ID,
    LABEL_PILL_ID,
    OWN_FILL_ID,
    OWN_AMBER_ID,
    OWN_OUTLINE_ID,
    OWN_LABEL_ID,
  ]) {
    instance.on('mouseenter', layerId, onPointerEnter);
    instance.on('mouseleave', layerId, onPointerLeave);
  }

  listenersBound = true;
}

function onReady(instance: MapLibreMap): void {
  setData(instance);
  bindPointer(instance);

  if (!userMoved && !didInitialFit && mappableCount.value > 0) {
    fitStations(instance);
  }

  signalLandingScreenshotReady(instance);
  syncPopup(instance);
}

function onStyleLoad(instance: MapLibreMap): void {
  setData(instance);
  bindPointer(instance);
  signalLandingScreenshotReady(instance);
  syncPopup(instance);
}

function focus(callsign: string): void {
  const instance = mapInstance();
  const feature = collection.value.features.find((entry) => entry.properties.callsign === callsign);

  if (!instance || !feature) {
    return;
  }

  instance.easeTo({ center: feature.geometry.coordinates, duration: 300 });
}

function fit(): void {
  const instance = mapInstance();

  if (!instance) {
    return;
  }

  fitStations(instance);
}

defineExpose({ focus, fit });

watch(markerOutlineColor, () => {
  const instance = mapInstance();

  if (!instance?.isStyleLoaded()) {
    return;
  }

  syncHeardStationPaint(instance);
});

watch([collection, ownCollection], () => {
  const instance = mapInstance();

  if (!instance?.isStyleLoaded()) {
    return;
  }

  setData(instance);

  if (!userMoved && !didInitialFit && mappableCount.value > 0) {
    fitStations(instance);
  }

  signalLandingScreenshotReady(instance);
});

watch(popupKey, () => {
  const instance = mapInstance();

  if (!instance) {
    return;
  }

  syncPopupWhenDetailsChange(instance);
});

watch(
  () => props.detailsCall,
  () => {
    const instance = mapInstance();

    if (!instance) {
      return;
    }

    syncPopupWhenDetailsChange(instance);
  },
);

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown);
});

onUnmounted(() => {
  const instance = mapInstance();

  if (instance && listenersBound) {
    unbindPointer(instance);
  }

  window.removeEventListener('keydown', onWindowKeydown);
  closePopup();
});
</script>

<template>
  <MapCanvas ref="mapCanvas" class="h-full min-h-64 w-full" @ready="onReady" @style-load="onStyleLoad" />
</template>
