<script setup lang="ts">
import {
  hamBandsOverlappingMHz,
  plotSwrReading,
  swrChartScales,
  type SwrReading,
} from '~/utils/antenna-swr';
import { formatFrequencyMHz } from '~/utils/channel-edit';

export interface SwrChartSeries {
  id: string;
  label: string;
  color: string;
  readings: SwrReading[];
  primary?: boolean;
}

const props = withDefaults(
  defineProps<{
    series: SwrChartSeries[];
    height?: number;
  }>(),
  {
    height: 280,
  },
);

const left = 44;
const right = 16;
const top = 12;
const bottom = 36;

const frame = ref<HTMLElement | null>(null);
const width = ref(720);

const plotWidth = computed(() => Math.max(1, width.value - left - right));
const plotHeight = computed(() => Math.max(1, props.height - top - bottom));

function syncWidth(): void {
  width.value = Math.max(320, frame.value?.clientWidth ?? 720);
}

onMounted(() => {
  syncWidth();

  if (typeof ResizeObserver === 'undefined' || !frame.value) {
    return;
  }

  const observer = new ResizeObserver(() => syncWidth());
  observer.observe(frame.value);
  onBeforeUnmount(() => observer.disconnect());
});

const allReadings = computed(() => props.series.flatMap((entry) => entry.readings));

const scales = computed(() =>
  swrChartScales(
    allReadings.value.map((reading) => reading.freqMHz),
    allReadings.value.map((reading) => reading.swr),
  ),
);

const bandOverlays = computed(() =>
  hamBandsOverlappingMHz(scales.value.xMinMHz, scales.value.xMaxMHz),
);

const yTicks = computed(() => {
  const ticks: number[] = [scales.value.yMin];
  const span = scales.value.yMax - scales.value.yMin;

  for (let step = 0.5; step < span; step += 0.5) {
    const value = scales.value.yMin + step;

    if (value < scales.value.yMax) {
      ticks.push(Math.round(value * 10) / 10);
    }
  }

  if (scales.value.yMax > scales.value.yMin) {
    ticks.push(scales.value.yMax);
  }

  return [...new Set(ticks)];
});

const xTicks = computed(() => {
  const { xMinMHz, xMaxMHz } = scales.value;
  const span = xMaxMHz - xMinMHz;
  const count = 5;
  const ticks: number[] = [];

  for (let index = 0; index <= count; index += 1) {
    ticks.push(xMinMHz + (span * index) / count);
  }

  return ticks;
});

function xPosition(freqMHz: number): number {
  const { xMinMHz, xMaxMHz } = scales.value;
  const fraction = (freqMHz - xMinMHz) / (xMaxMHz - xMinMHz || 1);
  return left + fraction * plotWidth.value;
}

function yPosition(swr: number): number {
  const { yMin, yMax } = scales.value;
  const fraction = (swr - yMin) / (yMax - yMin || 1);
  return top + plotHeight.value - fraction * plotHeight.value;
}

function linePath(readings: SwrReading[]): string {
  const points = readings.map((reading) => {
    const plotted = plotSwrReading(reading);
    return `${xPosition(plotted.freqMHz)},${yPosition(plotted.plotSwr)}`;
  });

  return points.join(' ');
}

const tooltip = ref<{ x: number; y: number; freqMHz: number; swr: number; offScale: boolean } | null>(null);

function showTooltip(event: MouseEvent, reading: SwrReading): void {
  const plotted = plotSwrReading(reading);
  const rect = frame.value?.getBoundingClientRect();

  if (!rect) {
    return;
  }

  tooltip.value = {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
    freqMHz: reading.freqMHz,
    swr: reading.swr,
    offScale: plotted.offScale,
  };
}

function hideTooltip(): void {
  tooltip.value = null;
}
</script>

<template>
  <div ref="frame" class="relative w-full">
    <svg
      :viewBox="`0 0 ${width} ${height}`"
      class="w-full text-muted"
      role="img"
      aria-label="SWR versus frequency"
    >
      <rect
        :x="left"
        :y="top"
        :width="plotWidth"
        :height="plotHeight"
        class="fill-muted/30 stroke-default"
        stroke-width="1"
      />

      <g v-for="overlay in bandOverlays" :key="overlay.band.id">
        <rect
          :x="xPosition(overlay.startMHz)"
          :y="top"
          :width="Math.max(0, xPosition(overlay.endMHz) - xPosition(overlay.startMHz))"
          :height="plotHeight"
          class="fill-primary/10"
        />
        <text
          :x="xPosition((overlay.startMHz + overlay.endMHz) / 2)"
          :y="top + 12"
          text-anchor="middle"
          class="fill-muted text-[9px]"
        >
          {{ overlay.band.name }}
        </text>
      </g>

      <line
        :x1="left"
        :x2="left + plotWidth"
        :y1="yPosition(1.5)"
        :y2="yPosition(1.5)"
        class="stroke-muted"
        stroke-width="1"
        stroke-dasharray="4 4"
      />
      <line
        :x1="left"
        :x2="left + plotWidth"
        :y1="yPosition(2)"
        :y2="yPosition(2)"
        class="stroke-muted"
        stroke-width="1"
        stroke-dasharray="4 4"
      />

      <g
        v-for="entry in series"
        :key="entry.id"
      >
        <polyline
          v-if="entry.readings.length >= 2"
          :points="linePath(entry.readings)"
          fill="none"
          :stroke="entry.color"
          :stroke-width="entry.primary ? 2 : 1.25"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <g v-for="(reading, index) in entry.readings" :key="`${entry.id}-${index}`">
          <circle
            :cx="xPosition(reading.freqMHz)"
            :cy="yPosition(plotSwrReading(reading).plotSwr)"
            :r="entry.primary ? 4 : 3"
            :fill="entry.color"
            class="cursor-default"
            @mouseenter="showTooltip($event, reading)"
            @mousemove="showTooltip($event, reading)"
            @mouseleave="hideTooltip"
          />
          <text
            v-if="plotSwrReading(reading).offScale"
            :x="xPosition(reading.freqMHz)"
            :y="yPosition(plotSwrReading(reading).plotSwr) - 8"
            text-anchor="middle"
            class="fill-muted text-[9px]"
          >
            &gt;10
          </text>
        </g>
      </g>

      <g v-for="tick in yTicks" :key="`y-${tick}`">
        <line
          :x1="left - 4"
          :x2="left"
          :y1="yPosition(tick)"
          :y2="yPosition(tick)"
          class="stroke-default"
        />
        <text
          :x="left - 6"
          :y="yPosition(tick) + 3"
          text-anchor="end"
          class="fill-muted text-[10px] tabular-nums"
        >
          {{ tick.toFixed(1) }}
        </text>
      </g>

      <g v-for="(tick, index) in xTicks" :key="`x-${index}`">
        <line
          :x1="xPosition(tick)"
          :x2="xPosition(tick)"
          :y1="top + plotHeight"
          :y2="top + plotHeight + 4"
          class="stroke-default"
        />
        <text
          :x="xPosition(tick)"
          :y="top + plotHeight + 16"
          text-anchor="middle"
          class="fill-muted text-[10px] tabular-nums"
        >
          {{ tick.toFixed(3) }}
        </text>
      </g>

      <text
        :x="left + plotWidth / 2"
        :y="height - 4"
        text-anchor="middle"
        class="fill-muted text-[10px]"
      >
        MHz
      </text>
      <text
        :x="10"
        :y="top + plotHeight / 2"
        text-anchor="middle"
        class="fill-muted text-[10px]"
        :transform="`rotate(-90 10 ${top + plotHeight / 2})`"
      >
        SWR
      </text>
    </svg>

    <div
      v-if="tooltip"
      class="pointer-events-none absolute z-10 rounded-md bg-default px-2 py-1 text-xs shadow-sm ring-1 ring-default"
      :style="{ left: `${tooltip.x + 12}px`, top: `${tooltip.y + 12}px` }"
    >
      {{ formatFrequencyMHz(tooltip.freqMHz * 1_000_000) }} MHz ·
      {{ tooltip.offScale ? '>10' : tooltip.swr.toFixed(2) }} SWR
    </div>
  </div>
</template>
