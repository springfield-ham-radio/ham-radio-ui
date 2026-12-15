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
  swrChartYAxisTickValues,
  swrChartYMax,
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
  bandFill: 'rgba(115, 115, 115, 0.08)',
};

let cssColorProbe: HTMLElement | undefined;

export function resolveCssColor(cssVariable: string, fallback: string): string {
  if (typeof document === 'undefined') {
    return fallback;
  }

  if (!cssColorProbe) {
    cssColorProbe = document.createElement('span');
    cssColorProbe.setAttribute('aria-hidden', 'true');
    cssColorProbe.style.position = 'fixed';
    cssColorProbe.style.left = '-9999px';
    cssColorProbe.style.visibility = 'hidden';
    cssColorProbe.style.pointerEvents = 'none';
    document.documentElement.appendChild(cssColorProbe);
  }

  cssColorProbe.style.color = `var(${cssVariable})`;
  const computed = getComputedStyle(cssColorProbe).color.trim();

  if (!computed || computed === 'transparent') {
    return fallback;
  }

  return normalizeColorToRgb(computed, fallback);
}

function normalizeColorToRgb(color: string, fallback: string): string {
  if (typeof document === 'undefined') {
    return fallback;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });

    if (!context) {
      return color.startsWith('rgb') ? color : fallback;
    }

    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;

    if (alpha === 0) {
      return fallback;
    }

    if (alpha === 255) {
      return `rgb(${red}, ${green}, ${blue})`;
    }

    return `rgba(${red}, ${green}, ${blue}, ${alpha / 255})`;
  } catch {
    return color.startsWith('rgb') ? color : fallback;
  }
}

export function readSwrChartThemeColors(): SwrChartThemeColors {
  if (typeof document === 'undefined') {
    return { ...FALLBACK_THEME };
  }

  const textMuted = resolveCssColor('--ui-text-muted', FALLBACK_THEME.textMuted);

  return {
    textMuted,
    border: resolveCssColor('--ui-border', FALLBACK_THEME.border),
    warning: resolveCssColor('--ui-warning', FALLBACK_THEME.warning),
    error: resolveCssColor('--ui-error', FALLBACK_THEME.error),
    bandFill: withAlpha(textMuted, 0.08),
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
  const plottedSwrValues: number[] = [];
  let hasReadingAboveTen = false;

  const lineSeries: LineSeriesOption[] = input.series.map((entry, index) => {
    const data: SwrChartDataPoint[] = entry.readings.map((reading) => {
      const plotted = plotSwrForChart(reading);
      plottedSwrValues.push(plotted.plotSwr);

      if (reading.swr > 10) {
        hasReadingAboveTen = true;
      }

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
      series.markLine = buildMarkLines(theme, bandOverlays, xMinMHz, xMaxMHz);
      series.markArea = buildBandMarkArea(bandOverlays, theme);
    }

    return series;
  });

  const { yMax, showTopClampLabel, interval } = swrChartYMax(plottedSwrValues, hasReadingAboveTen);
  const yTickValues = swrChartYAxisTickValues(yMax, interval);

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
      bottom: 4,
      textStyle: {
        color: theme.textMuted,
        fontSize: 11,
      },
    },
    grid: {
      left: 56,
      right: 28,
      top: 52,
      bottom: 84,
      containLabel: true,
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'line',
      },
      backgroundColor: withAlpha(
        resolveCssColor('--ui-bg', input.dark ? 'rgb(23, 23, 23)' : 'rgb(255, 255, 255)'),
        0.96,
      ),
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

          return `${item.marker}${escapeHtmlText(String(item.seriesName))}: ${swr.toFixed(2)}`;
        });

        return `${freqLabel}<br/>${lines.join('<br/>')}`;
      },
    },
    xAxis: {
      type: 'value',
      name: 'Frequency (MHz)',
      min: xMinMHz,
      max: xMaxMHz,
      nameLocation: 'middle',
      nameGap: 28,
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
      max: yMax,
      nameLocation: 'middle',
      nameRotate: 90,
      nameGap: 52,
      nameTextStyle: {
        color: theme.textMuted,
        fontSize: 12,
      },
      axisLabel: {
        color: theme.textMuted,
        fontSize: 11,
        customValues: yTickValues,
        formatter(value: number) {
          if (showTopClampLabel && value >= yMax - 1e-9) {
            return '>10';
          }

          if (Number.isInteger(value)) {
            return String(value);
          }

          return value.toFixed(1).replace(/\.0$/, '');
        },
      },
      axisTick: {
        alignWithLabel: true,
        customValues: yTickValues,
      },
      splitLine: {
        lineStyle: {
          color: theme.border,
          opacity: 0.35,
        },
      },
      axisLine: {
        lineStyle: {
          color: theme.border,
        },
      },
    },
    series: lineSeries,
  };
}

function buildMarkLines(
  theme: SwrChartThemeColors,
  bandOverlays: ReturnType<typeof hamBandsOverlappingMHz>,
  xMinMHz: number,
  xMaxMHz: number,
): MarkLineComponentOption {
  const edgeEpsilon = (xMaxMHz - xMinMHz) * 0.001 || 0.001;
  const bandEdges = bandOverlays.flatMap((overlay) => {
    const edges: Array<{ xAxis: number }> = [];

    if (overlay.startMHz > xMinMHz + edgeEpsilon) {
      edges.push({ xAxis: overlay.startMHz });
    }

    if (overlay.endMHz < xMaxMHz - edgeEpsilon) {
      edges.push({ xAxis: overlay.endMHz });
    }

    return edges;
  });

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
        lineStyle: { color: theme.warning, type: 'dashed', width: 1.5 },
        label: { color: theme.warning, formatter: '1.5', position: 'insideEndBottom' },
      },
      {
        yAxis: 2,
        lineStyle: { color: theme.error, type: 'dashed', width: 1.5 },
        label: { color: theme.error, formatter: '2.0', position: 'insideEndTop' },
      },
      ...bandEdges.map((edge) => ({
        xAxis: edge.xAxis,
        lineStyle: { color: theme.border, type: 'solid' as const, width: 1 },
        label: { show: false },
      })),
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

function escapeHtmlText(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseRgbComponents(color: string): { r: number; g: number; b: number } | undefined {
  const match = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);

  if (!match) {
    return undefined;
  }

  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
  };
}

function withAlpha(color: string, alpha: number): string {
  if (!color) {
    return FALLBACK_THEME.bandFill;
  }

  const rgb = parseRgbComponents(color);

  if (rgb) {
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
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

  return FALLBACK_THEME.bandFill;
}
