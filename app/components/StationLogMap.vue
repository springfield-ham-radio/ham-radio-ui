<script setup lang="ts">
import {
  LngLatBounds,
  Popup,
  type GeoJSONSource,
  type LngLatLike,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import { formatStationLocation } from '~/utils/antenna-station';
import type { StationLogQso } from '~/utils/station-log-db';
import {
  stationLogMapLegendItems,
  QSL_MARKER_COLOR,
  STATION_PIN_COLOR,
  selectedLocationKeysForQsoIds,
  stationLogMapFeatureCollection,
  stationLogMapPoints,
  stationLogUnmappedCount,
  resolveMapStyleUrl,
  stationMapFeatureCollection,
  stationMapPins,
  type StationMapPinInput,
} from '~/utils/station-log-map';

const SOURCE_ID = 'station-log-contacts';
const CLUSTER_LAYER_ID = 'station-log-contacts-clusters';
const CLUSTER_COUNT_LAYER_ID = 'station-log-contacts-cluster-count';
const UNCLUSTERED_LAYER_ID = 'station-log-contacts-unclustered';
const STATION_SOURCE_ID = 'station-log-stations';
const STATION_LAYER_ID = 'station-log-stations';
const STATION_PIN_IMAGE_ID = 'station-log-pin';

const props = defineProps<{
  qsos: StationLogQso[];
  stations: StationMapPinInput[];
  selectedQsoIds?: readonly string[];
}>();

const emit = defineEmits<{
  pick: [payload: { qsoIds: string[] }];
}>();

const colorMode = useColorMode();
const { mapStyle, customMapStyleUrl } = useAppearanceSettings();
const mapCanvas = useTemplateRef('mapCanvas');
const loadError = shallowRef<string | undefined>();

const styleUrl = computed(() => resolveMapStyleUrl(mapStyle.value, colorMode.value, customMapStyleUrl.value));

const points = computed(() => stationLogMapPoints(props.qsos));
const pins = computed(() => stationMapPins(props.stations));

const selectedLocationKeys = computed(() =>
  selectedLocationKeysForQsoIds(props.qsos, new Set(props.selectedQsoIds ?? [])),
);

function contactFeatureData() {
  return stationLogMapFeatureCollection(points.value, {
    selectedLocationKeys: selectedLocationKeys.value,
  });
}

const unmappedCount = computed(() => stationLogUnmappedCount(props.qsos));

const unmappedLabel = computed(() => {
  if (unmappedCount.value === 1) {
    return '1 unmapped (no grid/coords)';
  }

  return `${unmappedCount.value} unmapped (no grid/coords)`;
});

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

const legend = computed(() =>
  stationLogMapLegendItems({
    includeCluster: points.value.some((point) => point.status === 'mixed'),
    includeStation: pins.value.length > 0,
  }),
);

let popup: Popup | undefined;
let listenersBound = false;
let mapReady = false;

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

function stationPinImage(): ImageData | undefined {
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
  context.fillStyle = STATION_PIN_COLOR;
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

function ensureStationPin(instance: MapLibreMap): void {
  if (instance.hasImage(STATION_PIN_IMAGE_ID)) {
    return;
  }

  const image = stationPinImage();

  if (!image) {
    return;
  }

  instance.addImage(STATION_PIN_IMAGE_ID, image, { pixelRatio: 2 });
}

function ensureLayers(instance: MapLibreMap): void {
  ensureStationPin(instance);
  ensureStationSource(instance);

  if (!instance.getSource(SOURCE_ID)) {
    instance.addSource(SOURCE_ID, {
      type: 'geojson',
      data: contactFeatureData(),
      cluster: true,
      clusterMaxZoom: 12,
      clusterRadius: 50,
    });

    instance.addLayer({
      id: CLUSTER_LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#334155',
        'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 25, 22],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 0.92,
      },
    });

    instance.addLayer({
      id: CLUSTER_COUNT_LAYER_ID,
      type: 'symbol',
      source: SOURCE_ID,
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

    instance.addLayer({
      id: UNCLUSTERED_LAYER_ID,
      type: 'circle',
      source: SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': qslCircleColorExpression(),
        'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 1, 6, 8, 14],
        'circle-stroke-width': ['case', ['==', ['get', 'mapSelected'], 1], 3, 1.5],
        'circle-stroke-color': ['case', ['==', ['get', 'mapSelected'], 1], '#f59e0b', '#ffffff'],
        'circle-opacity': 0.95,
      },
    });
  }

  if (!instance.hasImage(STATION_PIN_IMAGE_ID) || instance.getLayer(STATION_LAYER_ID)) {
    return;
  }

  instance.addLayer({
    id: STATION_LAYER_ID,
    type: 'symbol',
    source: STATION_SOURCE_ID,
    layout: {
      'icon-image': STATION_PIN_IMAGE_ID,
      'icon-anchor': 'bottom',
      'icon-allow-overlap': true,
      'text-field': ['get', 'nickname'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 12,
      'text-anchor': 'top',
      'text-offset': [0, 0.15],
      'text-optional': true,
    },
    paint: {
      'text-color': '#f8fafc',
      'text-halo-color': '#0f172a',
      'text-halo-width': 1.25,
    },
  });
}

function ensureStationSource(instance: MapLibreMap): void {
  if (instance.getSource(STATION_SOURCE_ID)) {
    return;
  }

  instance.addSource(STATION_SOURCE_ID, {
    type: 'geojson',
    data: stationMapFeatureCollection(pins.value),
  });
}

function syncMap(instance: MapLibreMap, fit: boolean): void {
  ensureLayers(instance);

  geoJsonSource(instance, SOURCE_ID)?.setData(contactFeatureData());
  geoJsonSource(instance, STATION_SOURCE_ID)?.setData(stationMapFeatureCollection(pins.value));

  if (!fit) {
    return;
  }

  const current = points.value;
  const stationPins = pins.value;

  if (current.length === 0 && stationPins.length === 0) {
    instance.easeTo({ center: [0, 15], zoom: 1.2, duration: 300 });
    return;
  }

  const bounds = new LngLatBounds();

  for (const point of current) {
    bounds.extend([point.longitude, point.latitude]);
  }

  for (const pin of stationPins) {
    bounds.extend([pin.longitude, pin.latitude]);
  }

  instance.fitBounds(bounds, { padding: 48, maxZoom: 5, duration: 300 });
}

function setPopup(next: Popup | undefined): void {
  popup?.remove();
  popup = next;
  mapCanvas.value?.registerPopup(popup);
}

function openStations(ids: string[], lngLat: LngLatLike): void {
  const selected = pins.value.filter((pin) => ids.includes(pin.id));
  const instance = mapInstance();

  if (selected.length === 0 || !instance) {
    return;
  }

  const root = document.createElement('div');
  root.style.color = '#0f172a';

  for (const pin of selected) {
    const block = document.createElement('div');
    const name = document.createElement('div');
    name.textContent = pin.nickname;
    name.style.fontWeight = '600';
    const place = document.createElement('div');
    place.textContent = formatStationLocation(pin);
    block.append(name, place);
    root.append(block);
  }

  setPopup(
    new Popup({ closeButton: true, maxWidth: '260px' }).setLngLat(lngLat).setDOMContent(root).addTo(instance),
  );
}

function stationIdsAt(event: { features?: { properties?: { id?: unknown } | null }[] }): string[] {
  const ids: string[] = [];

  for (const feature of event.features ?? []) {
    const id = feature.properties?.id;

    if (typeof id === 'string' && !ids.includes(id)) {
      ids.push(id);
    }
  }

  return ids;
}

function openPoint(locationKey: string): void {
  const point = points.value.find((candidate) => candidate.locationKey === locationKey);

  if (!point) {
    return;
  }

  setPopup(undefined);
  emit('pick', { qsoIds: point.qsos.map((qso) => qso.id) });
}

async function revealLocationKey(locationKey: string): Promise<void> {
  const instance = mapInstance();
  const point = points.value.find((candidate) => candidate.locationKey === locationKey);

  if (!instance || !point) {
    return;
  }

  const coordinate: [number, number] = [point.longitude, point.latitude];

  const reveal = async (attempt = 0): Promise<void> => {
    if (attempt > 10) {
      instance.easeTo({ center: coordinate, zoom: 14, duration: 300 });
      return;
    }

    const pixel = instance.project(coordinate);
    const visible = instance.queryRenderedFeatures(pixel, { layers: [UNCLUSTERED_LAYER_ID] });

    if (visible.some((feature) => feature.properties?.locationKey === locationKey)) {
      instance.easeTo({ center: coordinate, zoom: Math.max(instance.getZoom(), 12), duration: 300 });
      return;
    }

    const clustered = instance.queryRenderedFeatures(pixel, { layers: [CLUSTER_LAYER_ID] });
    const cluster = clustered[0];
    const clusterId = Number(cluster?.properties?.cluster_id);
    const source = geoJsonSource(instance, SOURCE_ID);

    if (cluster && Number.isInteger(clusterId) && source) {
      try {
        const zoom = await source.getClusterExpansionZoom(clusterId);
        await new Promise<void>((resolve) => {
          instance.easeTo({ center: coordinate, zoom, duration: 300 });
          instance.once('moveend', () => resolve());
        });
        await reveal(attempt + 1);
        return;
      } catch {
        // Cluster disappeared before expansion.
      }
    }

    instance.easeTo({ center: coordinate, zoom: Math.min(instance.getZoom() + 2, 14), duration: 300 });
    await new Promise<void>((resolve) => {
      instance.once('moveend', () => resolve());
    });
    await reveal(attempt + 1);
  };

  await reveal();
}

function bindPointer(instance: MapLibreMap): void {
  if (listenersBound) {
    return;
  }

  listenersBound = true;

  instance.on('click', STATION_LAYER_ID, (event) => {
    const ids = stationIdsAt(event);

    if (ids.length === 0) {
      return;
    }

    openStations(ids, event.lngLat);
  });

  instance.on('click', CLUSTER_LAYER_ID, (event) => {
    void (async () => {
      const feature = event.features?.[0];
      const clusterId = Number(feature?.properties?.cluster_id);
      const source = geoJsonSource(instance, SOURCE_ID);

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

  instance.on('click', UNCLUSTERED_LAYER_ID, (event) => {
    if (instance.getLayer(STATION_LAYER_ID)) {
      const stationsHere = instance.queryRenderedFeatures(event.point, { layers: [STATION_LAYER_ID] });

      if (stationsHere.length > 0) {
        return;
      }
    }

    const locationKey = event.features?.[0]?.properties?.locationKey;

    if (typeof locationKey !== 'string') {
      return;
    }

    openPoint(locationKey);
  });

  for (const layerId of [CLUSTER_LAYER_ID, UNCLUSTERED_LAYER_ID, STATION_LAYER_ID]) {
    instance.on('mouseenter', layerId, () => {
      instance.getCanvas().style.cursor = 'pointer';
    });

    instance.on('mouseleave', layerId, () => {
      instance.getCanvas().style.cursor = '';
    });
  }
}

function onMapReady(instance: MapLibreMap): void {
  mapReady = true;
  syncMap(instance, true);
  bindPointer(instance);
}

watch(styleUrl, (url) => {
  const instance = mapInstance();

  if (!instance || !mapReady) {
    return;
  }

  instance.setStyle(url);
  instance.once('style.load', () => {
    syncMap(instance, false);
  });
});

watch([points, pins], () => {
  const instance = mapInstance();

  if (!instance?.isStyleLoaded() || !geoJsonSource(instance, SOURCE_ID)) {
    return;
  }

  syncMap(instance, true);
});

watch(selectedLocationKeys, () => {
  const instance = mapInstance();

  if (!instance?.isStyleLoaded() || !geoJsonSource(instance, SOURCE_ID)) {
    return;
  }

  syncMap(instance, false);
});

defineExpose({
  revealLocationKey,
});
</script>

<template>
  <section class="station-log-map relative flex h-full min-h-0 w-full flex-col" aria-label="Contact map">
    <div class="relative min-h-0 flex-1">
      <MapCanvas
        ref="mapCanvas"
        v-model:load-error="loadError"
        class="station-log-map__canvas v4-log-map-canvas h-full min-h-0 w-full overflow-hidden rounded-lg border"
        @ready="onMapReady"
      />

      <div
        v-if="legend.length > 0"
        class="v4-log-map-legend pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-md px-2 py-1.5"
        aria-label="Map legend"
      >
        <span
          v-for="item in legend"
          :key="item.key"
          class="pointer-events-auto inline-flex items-center gap-1 text-[11px] font-medium text-highlighted"
        >
          <UIcon :name="item.icon" class="size-3.5 shrink-0" :style="{ color: item.color }" aria-hidden="true" />
          {{ item.label }}
        </span>
      </div>

      <p
        v-if="unmappedCount > 0"
        class="v4-log-map-unmapped-pill pointer-events-none absolute top-2 right-2 rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums"
      >
        {{ unmappedLabel }}
      </p>
    </div>

    <UAlert
      v-if="loadError"
      class="mt-2 shrink-0"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Map unavailable"
      :description="loadError"
    />
  </section>
</template>
