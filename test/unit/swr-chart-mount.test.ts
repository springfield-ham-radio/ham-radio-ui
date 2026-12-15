// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SwrChart from '../../app/components/SwrChart.vue';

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

    const polyline = wrapper.find('polyline');
    expect(polyline.exists()).toBe(true);
    const points = polyline.attributes('points') ?? '';
    expect(points).not.toContain('NaN');

    const svg = wrapper.find('svg').element.innerHTML;
    expect(svg).toContain('2 m');
    expect(svg).toContain('>10');
  });
});
