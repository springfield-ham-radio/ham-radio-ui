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
      v-else-if="shape === 'aprs-triangle' || shape === 'aprs-type-mobile'"
      d="M12 3.5 21 20H3Z"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <path
      v-else-if="shape === 'aprs-type-fixed'"
      d="M12 2.8 21.5 10.5H18.6V20.8H5.4V10.5H2.5Z"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <circle
      v-else-if="shape === 'aprs-type-wx'"
      cx="12"
      cy="12"
      r="8.6"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="2"
    />
    <path
      v-else-if="shape === 'aprs-type-digi'"
      d="M12 2.4 21.6 12 12 21.6 2.4 12Z"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <rect
      v-else-if="shape === 'aprs-type-igate'"
      x="3.6"
      y="3.6"
      width="16.8"
      height="16.8"
      rx="2.2"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="2"
    />
    <g v-else-if="shape === 'aprs-type-object'">
      <path d="M11.5 3.5v17" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <path
        d="M11.5 5.5 19.5 9 11.5 12.5Z"
        :fill="hollow ? 'none' : 'currentColor'"
        stroke="currentColor"
        stroke-width="2"
        stroke-linejoin="round"
      />
    </g>
    <path
      v-else-if="shape === 'aprs-type-other'"
      d="M12 2.6 14.9 8.8 21.6 9.6 16.6 14.2 18 20.9 12 17.5 6 20.9 7.4 14.2 2.4 9.6 9.1 8.8Z"
      :fill="hollow ? 'none' : 'currentColor'"
      stroke="currentColor"
      stroke-width="2"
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
