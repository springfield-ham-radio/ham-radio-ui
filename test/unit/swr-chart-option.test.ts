// @vitest-environment happy-dom
import type { LineSeriesOption } from 'echarts/charts';
import type { XAXisComponentOption, YAXisComponentOption } from 'echarts/types/dist/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSwrChartOption,
  readSwrChartThemeColors,
  resolveCssColor,
} from '../../app/utils/swr-chart-option.ts';

describe('buildSwrChartOption', () => {
  const theme = {
    textMuted: '#888888',
    border: '#cccccc',
    warning: '#f59e0b',
    error: '#ef4444',
    bandFill: 'rgba(136, 136, 136, 0.08)',
  };

  it('auto-scales y to 3 for typical in-band readings and lays out axis names', () => {
    const option = buildSwrChartOption({
      theme,
      title: 'Dipole',
      series: [
        {
          id: 'primary',
          label: '2026-12-15',
          color: '#2563eb',
          readings: [
            { freqMHz: 144, swr: 1.3 },
            { freqMHz: 148, swr: 2.1 },
          ],
          primary: true,
        },
      ],
    });

    expect(option.title).toMatchObject({ text: 'SWR · Dipole', left: 0 });
    expect((option.xAxis as XAXisComponentOption).nameLocation).toBe('middle');
    expect((option.xAxis as XAXisComponentOption).nameGap).toBe(28);
    expect((option.yAxis as YAXisComponentOption).nameLocation).toBe('middle');
    expect((option.yAxis as YAXisComponentOption).nameRotate).toBe(90);
    expect((option.yAxis as YAXisComponentOption).max).toBe(3);

    const yFormatter = (option.yAxis as YAXisComponentOption).axisLabel?.formatter as (value: number) => string;
    expect(yFormatter(2)).toBe('2');
    expect(yFormatter(3)).toBe('3');
  });

  it('builds clamped data, mark lines, tooltip escaping, and top >10 label when needed', () => {
    const option = buildSwrChartOption({
      theme,
      title: 'Whip',
      series: [
        {
          id: 'primary',
          label: '2026-12-15',
          color: '#2563eb',
          readings: [
            { freqMHz: 144, swr: 1.5 },
            { freqMHz: 148, swr: 25 },
          ],
          primary: true,
        },
        {
          id: 'overlay',
          label: '2026-12-01 — trimmed',
          color: '#0ea5e9',
          readings: [{ freqMHz: 146, swr: 2.1 }],
        },
      ],
    });

    expect((option.yAxis as YAXisComponentOption).max).toBe(10);
    expect((option.yAxis as YAXisComponentOption).axisLabel?.customValues).toEqual([1, 2, 4, 6, 8, 10]);

    const yFormatter = (option.yAxis as YAXisComponentOption).axisLabel?.formatter as (value: number) => string;
    expect(yFormatter(10)).toBe('>10');
    expect(yFormatter(8)).toBe('8');

    expect(option.series).toHaveLength(2);

    const primary = option.series![0] as LineSeriesOption;
    const overlay = option.series![1] as LineSeriesOption;
    const highPoint = primary.data![1] as { value: [number, number]; actualSwr: number };

    expect(highPoint.value).toEqual([148, 10]);
    expect(highPoint.actualSwr).toBe(25);
    expect(overlay.markLine).toBeUndefined();
    expect(overlay.markArea).toBeUndefined();

    const markLineData = primary.markLine?.data ?? [];
    const referenceY = markLineData
      .map((entry) => (entry as { yAxis?: number }).yAxis)
      .filter((value): value is number => value !== undefined);
    expect(referenceY).toEqual([1.5, 2]);

    const markAreaJson = JSON.stringify(primary.markArea);
    expect(markAreaJson).toContain('2 m');

    const tooltip = option.tooltip as { formatter?: (params: unknown) => string };
    const tooltipText = tooltip.formatter?.([
      {
        axisValue: 146,
        seriesName: '2026-12-15',
        marker: '● ',
        data: { value: [146, 1.3], actualSwr: 1.34 },
      },
    ]);

    expect(tooltipText).toContain('146 MHz');
    expect(tooltipText).toContain('1.34');

    const unsafeTooltip = tooltip.formatter?.([
      {
        axisValue: 146,
        seriesName: '2026-12-01 <b>x</b>',
        marker: '● ',
        data: { value: [146, 1.3], actualSwr: 1.34 },
      },
    ]);

    expect(unsafeTooltip).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(unsafeTooltip).not.toContain('<b>x</b>');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves Nuxt UI CSS variables to rgb and a translucent band fill', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      color: 'oklch(0.55 0.2 250)',
    } as CSSStyleDeclaration);

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '',
      fillRect: vi.fn(),
      getImageData: () => ({ data: Uint8ClampedArray.from([115, 115, 115, 255]) }),
    } as unknown as CanvasRenderingContext2D);

    const muted = resolveCssColor('--ui-text-muted', '#888888');
    expect(muted).toMatch(/^rgb\(/);

    const colors = readSwrChartThemeColors();
    expect(colors.bandFill).toMatch(/^rgba\(/);
    expect(Number(colors.bandFill.match(/,\s*([\d.]+)\)$/)?.[1])).toBeLessThan(1);
  });
});
