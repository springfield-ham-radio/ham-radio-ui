<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import { use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import VChart from 'vue-echarts';
import {
  buildSwrChartOption,
  readSwrChartThemeColors,
  type SwrChartSeries,
} from '~/utils/swr-chart-option';

export type { SwrChartSeries };

use([
  SVGRenderer,
  LineChart,
  GridComponent,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  MarkAreaComponent,
]);

const props = withDefaults(
  defineProps<{
    series: SwrChartSeries[];
    title?: string;
    height?: number;
  }>(),
  { height: 320 },
);

const colorMode = useColorMode();
const themeColors = ref(readSwrChartThemeColors());

watch(
  () => colorMode.value,
  () => {
    themeColors.value = readSwrChartThemeColors();
  },
  { flush: 'post' },
);

onMounted(() => {
  themeColors.value = readSwrChartThemeColors();
});

const chartOption = computed(() =>
  buildSwrChartOption({
    series: props.series,
    title: props.title,
    theme: themeColors.value,
    dark: colorMode.value === 'dark',
  }),
);

const chartTheme = computed(() => (colorMode.value === 'dark' ? 'dark' : undefined));
</script>

<template>
  <VChart
    class="w-full"
    :option="chartOption"
    :theme="chartTheme"
    autoresize
    :style="{ height: `${height}px` }"
  />
</template>
