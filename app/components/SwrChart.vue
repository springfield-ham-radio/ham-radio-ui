<script setup lang="ts">
import {
  hamBandsOverlappingMHz,
  plotSwrForChart,
  swrChartXDomain,
  swrChartXTicks,
  swrChartYDomain,
  swrChartYTicks,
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
    title?: string;
    height?: number;
  }>(),
  { height: 300 },
);

const left = 48;
const right = 44;
const top = 24;
const bottom = 52;
const refLines = [1.5, 2] as const;
const clipId = 'swr-chart-plot-clip';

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
const offScaleAbove10 = computed(() => allReadings.value.some((reading) => reading.swr > 10));
const xTicks = computed(() => swrChartXTicks(xDomain.value.xMinMHz, xDomain.value.xMaxMHz));
const yTicks = computed(() => swrChartYTicks(yDomain.value.yMax, offScaleAbove10.value));
const bandOverlays = computed(() => hamBandsOverlappingMHz(xDomain.value.xMinMHz, xDomain.value.xMaxMHz));

const plottedSeries = computed(() =>
  props.series.map((entry) => ({
    ...entry,
    points: entry.readings.map((reading): PlottedPoint => ({ reading, ...plotSwrForChart(reading) })),
  })),
);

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

function refLineClass(ref: number): string {
  return ref >= 2 ? 'stroke-error/70' : 'stroke-warning/75';
}

function refLabelClass(ref: number): string {
  return ref >= 2 ? 'fill-error text-[11px] font-medium' : 'fill-warning text-[11px] font-medium';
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
  <div class="flex flex-col gap-2">
    <p v-if="title" class="text-sm font-medium text-highlighted">
      SWR — {{ title }}
    </p>

    <div ref="frame" class="relative w-full text-toned">
      <svg
        :viewBox="`0 0 ${width} ${height}`"
        class="w-full"
        role="img"
        aria-label="SWR versus frequency"
      >
        <defs>
          <clipPath :id="clipId">
            <rect :x="left" :y="top" :width="plotWidth" :height="plotHeight" />
          </clipPath>
        </defs>

        <rect
          :x="left"
          :y="top"
          :width="plotWidth"
          :height="plotHeight"
          class="fill-neutral-100 stroke-neutral-300 dark:fill-neutral-900 dark:stroke-neutral-700"
          stroke-width="1"
        />

        <g :clip-path="`url(#${clipId})`">
          <g v-for="overlay in bandOverlays" :key="overlay.id">
            <rect
              :x="xPosition(overlay.startMHz)"
              :y="top"
              :width="Math.max(0, xPosition(overlay.endMHz) - xPosition(overlay.startMHz))"
              :height="plotHeight"
              class="fill-sky-500/10 dark:fill-sky-400/15"
            />
            <text
              :x="xPosition((overlay.startMHz + overlay.endMHz) / 2)"
              :y="top + 14"
              text-anchor="middle"
              class="fill-current text-[11px] font-medium"
            >
              {{ overlay.name }}
            </text>
          </g>

          <g v-for="tick in yTicks" :key="`grid-y-${tick.value}`">
            <line
              :x1="left"
              :x2="left + plotWidth"
              :y1="yPosition(tick.value)"
              :y2="yPosition(tick.value)"
              class="stroke-neutral-300/70 dark:stroke-neutral-600/70"
              stroke-width="1"
            />
          </g>

          <g v-for="tick in xTicks" :key="`grid-x-${tick.value}`">
            <line
              :x1="xPosition(tick.value)"
              :x2="xPosition(tick.value)"
              :y1="top"
              :y2="top + plotHeight"
              class="stroke-neutral-300/70 dark:stroke-neutral-600/70"
              stroke-width="1"
            />
          </g>

          <line
            v-for="ref in refLines"
            :key="`ref-${ref}`"
            :x1="left"
            :x2="left + plotWidth"
            :y1="yPosition(ref)"
            :y2="yPosition(ref)"
            :class="refLineClass(ref)"
            stroke-width="1.5"
            stroke-dasharray="6 4"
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
                class="fill-current text-[11px] font-medium"
              >
                &gt;10
              </text>
            </g>
          </g>
        </g>

        <text
          v-for="ref in refLines"
          :key="`ref-label-${ref}`"
          :x="left + plotWidth + 4"
          :y="yPosition(ref) + 4"
          :class="refLabelClass(ref)"
        >
          {{ ref.toFixed(1) }}
        </text>

        <g v-for="tick in yTicks" :key="`y-${tick.value}`">
          <line
            :x1="left - 4"
            :x2="left"
            :y1="yPosition(tick.value)"
            :y2="yPosition(tick.value)"
            class="stroke-neutral-400 dark:stroke-neutral-500"
            stroke-width="1"
          />
          <text
            :x="left - 8"
            :y="yPosition(tick.value) + 4"
            text-anchor="end"
            class="fill-current text-[11px] tabular-nums"
          >
            {{ tick.label }}
          </text>
        </g>

        <g v-for="tick in xTicks" :key="`x-${tick.value}`">
          <line
            :x1="xPosition(tick.value)"
            :x2="xPosition(tick.value)"
            :y1="top + plotHeight"
            :y2="top + plotHeight + 4"
            class="stroke-neutral-400 dark:stroke-neutral-500"
            stroke-width="1"
          />
          <text
            :x="xPosition(tick.value)"
            :y="top + plotHeight + 18"
            text-anchor="middle"
            class="fill-current text-[11px] tabular-nums"
          >
            {{ tick.label }}
          </text>
        </g>

        <text
          :x="left + plotWidth / 2"
          :y="height - 6"
          text-anchor="middle"
          class="fill-current text-xs font-medium"
        >
          Frequency (MHz)
        </text>
        <text
          :x="14"
          :y="top + plotHeight / 2"
          text-anchor="middle"
          class="fill-current text-xs font-medium"
          :transform="`rotate(-90 14 ${top + plotHeight / 2})`"
        >
          SWR
        </text>
      </svg>

      <div
        v-if="tooltip"
        class="pointer-events-none absolute z-10 rounded-md bg-default px-2 py-1 text-xs text-highlighted shadow-sm ring-1 ring-default"
        :style="{ left: `${tooltip.x + 12}px`, top: `${tooltip.y + 12}px` }"
      >
        {{ formatFrequencyMHz(tooltip.freqMHz * 1_000_000) }} MHz · {{ tooltip.swr.toFixed(2) }} SWR
      </div>
    </div>
  </div>
</template>
