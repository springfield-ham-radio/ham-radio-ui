<script setup lang="ts">
import {
  formatStationCompactSelectLabel,
  formatStationSummary,
  hasStationLocation,
  type RadioStation,
} from '~/utils/antenna-station';
import { TRIP_START_COORDINATES, TRIP_START_NONE, typedCoordinateError } from '~/utils/trip-channels';

const startId = defineModel<string>('startId', { required: true });
const latitudeText = defineModel<string>('latitudeText', { required: true });
const longitudeText = defineModel<string>('longitudeText', { required: true });

const props = defineProps<{
  stations: RadioStation[];
}>();

const items = computed(() => [
  { label: 'None', value: TRIP_START_NONE },
  ...props.stations.filter((station) => hasStationLocation(station)).map((station) => ({
    label: formatStationCompactSelectLabel(station),
    value: station.id,
  })),
  { label: 'Type coordinates', value: TRIP_START_COORDINATES },
]);

const selectedStationTitle = computed(() => {
  const station = props.stations.find((entry) => entry.id === startId.value);

  if (!station) {
    return undefined;
  }

  return formatStationSummary(station);
});

const latitudeError = computed(() =>
  startId.value === TRIP_START_COORDINATES ? typedCoordinateError(latitudeText.value, 'latitude') : undefined,
);
const longitudeError = computed(() =>
  startId.value === TRIP_START_COORDINATES ? typedCoordinateError(longitudeText.value, 'longitude') : undefined,
);
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
    <div class="flex min-w-0 items-center gap-1.5">
      <span class="text-xs text-muted whitespace-nowrap">Distance from</span>
      <USelect
        v-model="startId"
        :items="items"
        value-key="value"
        color="neutral"
        size="sm"
        class="w-44 max-w-[11rem] min-w-0 sm:w-52 sm:max-w-[13rem]"
        aria-label="Distance from"
        :title="selectedStationTitle"
      />
    </div>
    <template v-if="startId === TRIP_START_COORDINATES">
      <UFormField :error="latitudeError" class="w-24">
        <UInput
          v-model="latitudeText"
          placeholder="Latitude"
          size="sm"
          class="w-full"
          aria-label="Start latitude"
        />
      </UFormField>
      <UFormField :error="longitudeError" class="w-24">
        <UInput
          v-model="longitudeText"
          placeholder="Longitude"
          size="sm"
          class="w-full"
          aria-label="Start longitude"
        />
      </UFormField>
    </template>
  </div>
</template>