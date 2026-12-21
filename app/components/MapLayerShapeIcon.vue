<script setup lang="ts">
import type { MapMarkerShape } from '~/utils/map-marker-shapes';

const props = withDefaults(
  defineProps<{
    shape: MapMarkerShape;
    hollow?: boolean;
    size?: number;
  }>(),
  {
    hollow: false,
    size: 14,
  },
);

const viewBox = '0 0 24 24';
</script>

<template>
  <svg
    :width="size"
    :height="size"
    :viewBox="viewBox"
    class="shrink-0"
    aria-hidden="true"
    :class="hollow ? 'v4-map-shape-icon--hollow' : 'v4-map-shape-icon'"
  >
    <g v-if="shape === 'repeater-diamond'" transform="translate(12 12) rotate(45)">
      <rect x="-5" y="-5" width="10" height="10" rx="1.5" :fill="hollow ? 'none' : 'currentColor'" stroke="currentColor" stroke-width="1.5" />
    </g>
    <g v-else-if="shape === 'channel-ring'">
      <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2" />
      <circle cx="12" cy="12" r="2.5" :fill="hollow ? 'none' : 'currentColor'" />
    </g>
    <rect
      v-else-if="shape === 'contact-square' || shape === 'cluster-square'"
      x="5"
      y="5"
      width="14"
      height="14"
      rx="3"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="1.5"
    />
    <path
      v-else-if="shape === 'aprs-triangle'"
      d="M12 5 L19 18 H5 Z"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linejoin="round"
    />
    <g v-else-if="shape === 'station-home-pin' || shape === 'station-other-pin'">
      <path
        d="M12 21s-7-6.5-7-11a7 7 0 1 1 14 0c0 4.5-7 11-7 11z"
        :fill="hollow ? 'none' : 'currentColor'"
        stroke="currentColor"
        stroke-width="1.5"
      />
      <path v-if="shape === 'station-home-pin'" d="M12 9.5 14.5 12 H9.5 Z" fill="currentColor" />
      <path v-else d="M12 8.5v6 M9.5 11.5h5" stroke="currentColor" stroke-width="1.2" />
    </g>
    <circle
      v-else
      cx="12"
      cy="12"
      r="6"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="1.5"
    />
  </svg>
</template>
