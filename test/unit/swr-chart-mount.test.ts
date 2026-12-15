// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SwrChart from '../../app/components/SwrChart.vue';
import { swrChartXDomain, swrChartXTicks } from '../../app/utils/antenna-swr.ts';

beforeEach(() => {
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('ref', ref);
  vi.stubGlobal('onMounted', (fn: () => void) => fn());
  vi.stubGlobal('onBeforeUnmount', () => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SwrChart', () => {
  it('draws polyline points without NaN, shades 2 m, and labels off-scale SWR', () => {
    const wrapper = mount(SwrChart, {
      props: {
        title: 'Whip',
        series: [
          {
            id: 'a',
            label: 'today',
            color: '#2563eb',
            readings: [
              { freqMHz: 144, swr: 1.5 },
              { freqMHz: 148, swr: 12 },
            ],
            primary: true,
          },
        ],
      },
      global: {
        stubs: { transition: false },
      },
    });

    expect(wrapper.text()).toContain('SWR — Whip');
    expect(wrapper.text()).toContain('Frequency (MHz)');
    expect(wrapper.text()).toContain('SWR');

    const domain = swrChartXDomain([144, 148]);
    const tickLabels = swrChartXTicks(domain.xMinMHz, domain.xMaxMHz).map((tick) => tick.label);
    expect(wrapper.text()).toContain(tickLabels[0]);
    expect(wrapper.text()).not.toMatch(/143\.9/);

    const polyline = wrapper.find('polyline');
    expect(polyline.exists()).toBe(true);
    const points = polyline.attributes('points') ?? '';
    expect(points).not.toContain('NaN');

    const svg = wrapper.find('svg').element.innerHTML;
    expect(svg).toContain('2 m');
    expect(svg).toMatch(/&gt;10|>10/);
  });
});
