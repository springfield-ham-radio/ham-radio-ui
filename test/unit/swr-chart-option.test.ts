import type { LineSeriesOption } from 'echarts/charts';
import type { XAXisComponentOption, YAXisComponentOption } from 'echarts/types/dist/shared';
import { describe, expect, it } from 'vitest';
import { buildSwrChartOption } from '../../app/utils/swr-chart-option.ts';

describe('buildSwrChartOption', () => {
  const theme = {
    textMuted: '#888888',
    border: '#cccccc',
    warning: '#f59e0b',
    error: '#ef4444',
    bandFill: 'rgba(37, 99, 235, 0.12)',
  };

  it('builds axis names, clamped series data, mark lines, and the 2 m band', () => {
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

    expect(option.title).toMatchObject({ text: 'SWR · Whip' });
    expect((option.xAxis as XAXisComponentOption).name).toBe('Frequency (MHz)');
    expect((option.yAxis as YAXisComponentOption).name).toBe('SWR');
    expect((option.yAxis as YAXisComponentOption).min).toBe(1);
    expect((option.yAxis as YAXisComponentOption).max).toBe(10);

    const yFormatter = (option.yAxis as YAXisComponentOption).axisLabel?.formatter as (value: number) => string;
    expect(yFormatter(10)).toBe('>10');
    expect(yFormatter(2)).toBe('2.0');

    expect(option.series).toHaveLength(2);

    const primary = option.series![0] as LineSeriesOption;
    const overlay = option.series![1] as LineSeriesOption;
    const highPoint = primary.data![1] as { value: [number, number]; actualSwr: number };

    expect(highPoint.value).toEqual([148, 10]);
    expect(highPoint.actualSwr).toBe(25);
    expect(overlay.markLine).toBeUndefined();
    expect(overlay.markArea).toBeUndefined();

    const markLineData = primary.markLine?.data ?? [];
    expect(markLineData.map((entry) => (entry as { yAxis?: number }).yAxis)).toEqual([1.5, 2]);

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
  });
});
