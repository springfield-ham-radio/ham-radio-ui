import type { ComposeOption } from 'echarts/core';
import type { LineSeriesOption } from 'echarts/charts';
import type {
  GridComponentOption,
  LegendComponentOption,
  MarkAreaComponentOption,
  MarkLineComponentOption,
  TitleComponentOption,
  TooltipComponentOption,
} from 'echarts/components';
import {
  hamBandsOverlappingMHz,
  plotSwrForChart,
  swrChartXDomain,
  type SwrReading,
} from '~/utils/antenna-swr';

export interface SwrChartSeries {
  id: string;
  label: string;
  color: string;
  readings: SwrReading[];
  primary?: boolean;
}

export interface SwrChartThemeColors {
  textMuted: string;
  border: string;
  warning: string;
  error: string;
  bandFill: string;
}

export type SwrChartOption = ComposeOption<
  | LineSeriesOption
  | TitleComponentOption
  | GridComponentOption
  | TooltipComponentOption
  | LegendComponentOption
  | MarkLineComponentOption
  | MarkAreaComponentOption
>;

interface SwrChartDataPoint {
  value: [number, number];
  actualSwr: number;
}

const FALLBACK_THEME: SwrChartThemeColors = {
  textMuted: '#737373',
  border: '#d4d4d4',
  warning: '#f59e0b',
  error: '#ef4444',
  bandFill: 'rgba(37, 99, 235, 0.12)',
};

export function readSwrChartThemeColors(): SwrChartThemeColors {
  if (typeof document === 'undefined') {
    return { ...FALLBACK_THEME };
  }

  const style = getComputedStyle(document.documentElement);
  const read = (variable: string, fallback: string) => style.getPropertyValue(variable).trim() || fallback;
  const primary = read('--ui-primary', '#2563eb');

  return {
    textMuted: read('--ui-text-muted', FALLBACK_THEME.textMuted),
    border: read('--ui-border', FALLBACK_THEME.border),
    warning: read('--ui-warning', FALLBACK_THEME.warning),
    error: read('--ui-error', FALLBACK_THEME.error),
    bandFill: withAlpha(primary, 0.14),
  };
}

export function buildSwrChartOption(input: {
  series: readonly SwrChartSeries[];
  title?: string;
  theme?: SwrChartThemeColors;
  dark?: boolean;
}): SwrChartOption {
  const theme = input.theme ?? FALLBACK_THEME;
  const allReadings = input.series.flatMap((entry) => entry.readings);
  const { xMinMHz, xMaxMHz } = swrChartXDomain(allReadings.map((reading) => reading.freqMHz));
  const bandOverlays = hamBandsOverlappingMHz(xMinMHz, xMaxMHz);
  const chartTitle = input.title?.trim() ? `SWR · ${input.title.trim()}` : 'SWR';

  const lineSeries: LineSeriesOption[] = input.series.map((entry, index) => {
    const data: SwrChartDataPoint[] = entry.readings.map((reading) => {
      const plotted = plotSwrForChart(reading);

      return {
        value: [reading.freqMHz, plotted.plotSwr],
        actualSwr: reading.swr,
      };
    });

    const series: LineSeriesOption = {
      id: entry.id,
      name: entry.label,
      type: 'line',
      showSymbol: true,
      symbol: 'circle',
      symbolSize: entry.primary ? 7 : 5,
      connectNulls: false,
      lineStyle: {
        width: entry.primary ? 2.5 : 1.5,
        color: entry.color,
      },
      itemStyle: {
        color: entry.color,
      },
      emphasis: {
        focus: 'series',
      },
      data,
    };

    if (index === 0) {
      series.markLine = buildReferenceMarkLines(theme);
      series.markArea = buildBandMarkArea(bandOverlays, theme);
    }

    return series;
  });

  return {
    backgroundColor: 'transparent',
    animation: false,
    title: {
      text: chartTitle,
      left: 0,
      textStyle: {
        color: theme.textMuted,
        fontSize: 14,
        fontWeight: 600,
      },
    },
    legend: {
      bottom: 0,
      textStyle: {
        color: theme.textMuted,
        fontSize: 11,
      },
    },
    grid: {
      left: 48,
      right: 24,
      top: 40,
      bottom: 56,
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'line',
      },
      backgroundColor: input.dark ? 'rgba(23, 23, 23, 0.96)' : 'rgba(255, 255, 255, 0.96)',
      borderColor: theme.border,
      textStyle: {
        color: theme.textMuted,
        fontSize: 12,
      },
      formatter(params) {
        const items = Array.isArray(params) ? params : [params];
        const first = items[0];

        if (!first) {
          return '';
        }

        const freqMHz = Number(first.axisValue);
        const freqLabel = Number.isFinite(freqMHz) ? `${freqMHz} MHz` : String(first.axisValue);
        const lines = items.map((item) => {
          const point = item.data as SwrChartDataPoint;
          const swr = point?.actualSwr ?? point?.value?.[1] ?? 0;

          return `${item.marker}${item.seriesName}: ${swr.toFixed(2)}`;
        });

        return `${freqLabel}<br/>${lines.join('<br/>')}`;
      },
    },
    xAxis: {
      type: 'value',
      name: 'Frequency (MHz)',
      min: xMinMHz,
      max: xMaxMHz,
      nameTextStyle: {
        color: theme.textMuted,
        fontSize: 12,
      },
      axisLabel: {
        color: theme.textMuted,
        fontSize: 11,
      },
      axisLine: {
        lineStyle: {
          color: theme.border,
        },
      },
      splitLine: {
        lineStyle: {
          color: theme.border,
          opacity: 0.35,
        },
      },
    },
    yAxis: {
      type: 'value',
      name: 'SWR',
      min: 1,
      max: 10,
      nameTextStyle: {
        color: theme.textMuted,
        fontSize: 12,
      },
      axisLabel: {
        color: theme.textMuted,
        fontSize: 11,
        formatter(value: number) {
          return value >= 10 ? '>10' : value.toFixed(1);
        },
      },
      axisLine: {
        lineStyle: {
          color: theme.border,
        },
      },
      splitLine: {
        lineStyle: {
          color: theme.border,
          opacity: 0.35,
        },
      },
    },
    series: lineSeries,
  };
}

function buildReferenceMarkLines(theme: SwrChartThemeColors): MarkLineComponentOption {
  return {
    symbol: 'none',
    silent: true,
    lineStyle: {
      type: 'dashed',
      width: 1.5,
    },
    label: {
      show: true,
      position: 'end',
      fontSize: 11,
    },
    data: [
      {
        yAxis: 1.5,
        lineStyle: { color: theme.warning },
        label: { color: theme.warning, formatter: '1.5' },
      },
      {
        yAxis: 2,
        lineStyle: { color: theme.error },
        label: { color: theme.error, formatter: '2.0' },
      },
    ],
  };
}

function buildBandMarkArea(
  bandOverlays: ReturnType<typeof hamBandsOverlappingMHz>,
  theme: SwrChartThemeColors,
): MarkAreaComponentOption {
  return {
    silent: true,
    itemStyle: {
      color: theme.bandFill,
      borderWidth: 0,
    },
    label: {
      show: true,
      position: 'insideTop',
      color: theme.textMuted,
      fontSize: 11,
      fontWeight: 500,
    },
    data: bandOverlays.map((overlay) => [
      { name: overlay.name, xAxis: overlay.startMHz },
      { xAxis: overlay.endMHz },
    ]),
  };
}

function withAlpha(color: string, alpha: number): string {
  if (!color) {
    return FALLBACK_THEME.bandFill;
  }

  if (color.startsWith('rgba(') || color.startsWith('rgb(')) {
    return color;
  }

  if (color.startsWith('#') && (color.length === 7 || color.length === 4)) {
    const hex = color.length === 4
      ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`
      : color;
    const red = Number.parseInt(hex.slice(1, 3), 16);
    const green = Number.parseInt(hex.slice(3, 5), 16);
    const blue = Number.parseInt(hex.slice(5, 7), 16);

    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }

  return color;
}
