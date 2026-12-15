<script setup lang="ts">
import {
  hamBandsOverlappingMHz,
  plotSwrForChart,
  swrChartXDomain,
  swrChartYDomain,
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

interface PlottedPoint {
  reading: SwrReading;
  plotSwr: number;
  offScale: boolean;
}

const props = withDefaults(
  defineProps<{
    series: SwrChartSeries[];
    height?: number;
  }>(),
  { height: 280 },
);

const left = 44;
const right = 16;
const top = 20;
const bottom = 36;
const refLines = [1.5, 2] as const;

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
const xDomain = computed(() => swrChartXDomain(allReadings.value.map((reading) => reading.freqMHz)));
const yDomain = computed(() => swrChartYDomain(allReadings.value.map((reading) => reading.swr)));
const bandOverlays = computed(() => hamBandsOverlappingMHz(xDomain.value.xMinMHz, xDomain.value.xMaxMHz));

const plottedSeries = computed(() =>
  props.series.map((entry) => ({
    ...entry,
    points: entry.readings.map((reading): PlottedPoint => ({ reading, ...plotSwrForChart(reading) })),
  })),
);

const yTicks = computed(() => {
  const { yMin, yMax } = yDomain.value;
  const ticks = new Set<number>([yMin, yMax]);

  for (const line of refLines) {
    if (line >= yMin && line <= yMax) {
      ticks.add(line);
    }
  }

  if (yMax >= 3) {
    ticks.add(3);
  }

  return [...ticks].sort((left, right) => left - right);
});

const xTicks = computed(() => {
  const { xMinMHz, xMaxMHz } = xDomain.value;
  const span = xMaxMHz - xMinMHz;

  return Array.from({ length: 6 }, (_, index) => xMinMHz + (span * index) / 5);
});

function xPosition(freqMHz: number): number {
  const { xMinMHz, xMaxMHz } = xDomain.value;
  return left + ((freqMHz - xMinMHz) / (xMaxMHz - xMinMHz || 1)) * plotWidth.value;
}

function yPosition(swr: number): number {
  const { yMin, yMax } = yDomain.value;
  return top + plotHeight.value - ((swr - yMin) / (yMax - yMin || 1)) * plotHeight.value;
}

function linePath(points: PlottedPoint[]): string {
  return points.map((point) => `${xPosition(point.reading.freqMHz)},${yPosition(point.plotSwr)}`).join(' ');
}

const tooltip = ref<{ x: number; y: number; freqMHz: number; swr: number } | null>(null);

function showTooltip(event: MouseEvent, point: PlottedPoint): void {
  const rect = frame.value?.getBoundingClientRect();

  if (!rect) {
    return;
  }

  tooltip.value = {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
    freqMHz: point.reading.freqMHz,
    swr: point.reading.swr,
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

      <g v-for="overlay in bandOverlays" :key="overlay.id">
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
          {{ overlay.name }}
        </text>
      </g>

      <line
        v-for="ref in refLines"
        :key="ref"
        :x1="left"
        :x2="left + plotWidth"
        :y1="yPosition(ref)"
        :y2="yPosition(ref)"
        class="stroke-muted"
        stroke-width="1"
        stroke-dasharray="4 4"
      />

      <g v-for="entry in plottedSeries" :key="entry.id">
        <polyline
          v-if="entry.points.length >= 2"
          :points="linePath(entry.points)"
          fill="none"
          :stroke="entry.color"
          :stroke-width="entry.primary ? 2 : 1.25"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <g v-for="(point, index) in entry.points" :key="`${entry.id}-${index}`">
          <circle
            :cx="xPosition(point.reading.freqMHz)"
            :cy="yPosition(point.plotSwr)"
            :r="entry.primary ? 4 : 3"
            :fill="entry.color"
            class="cursor-default"
            @mouseenter="showTooltip($event, point)"
            @mousemove="showTooltip($event, point)"
            @mouseleave="hideTooltip"
          />
          <text
            v-if="point.offScale"
            :x="xPosition(point.reading.freqMHz)"
            :y="yPosition(point.plotSwr) - 8"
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

      <text :x="left + plotWidth / 2" :y="height - 4" text-anchor="middle" class="fill-muted text-[10px]">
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
      {{ formatFrequencyMHz(tooltip.freqMHz * 1_000_000) }} MHz · {{ tooltip.swr.toFixed(2) }} SWR
    </div>
  </div>
</template>
