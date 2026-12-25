// @vitest-environment happy-dom
import { computed, defineComponent, ref, useTemplateRef } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MapLayerChips from '../../app/components/MapLayerChips.vue';
import { MAP_PAGE_LAYER_CONTROLS } from '../../app/utils/map-page-settings';
import { mapLayerShape } from '../../app/utils/map-marker-shapes';

const MapLayerShapeIcon = defineComponent({
  name: 'MapLayerShapeIcon',
  props: {
    shape: { type: String, required: true },
    hollow: { type: Boolean, default: false },
    size: { type: Number, default: 14 },
  },
  template: '<span data-test="shape-icon" :data-shape="shape" :data-hollow="hollow ? \'true\' : undefined" />',
});

const UTooltip = defineComponent({
  name: 'UTooltip',
  props: {
    text: { type: String, default: undefined },
  },
  template: '<span data-test="tooltip" :data-text="text"><slot /></span>',
});

describe('MapLayerChips', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const defaultSettings = {
    repeaters: true,
    channels: false,
    log: false,
    aprs: false,
    stations: false,
    trips: false,
  };

  const defaultCounts = {
    repeaters: 3,
    channels: 4,
    log: 5,
    aprs: 0,
    stations: 1,
    trips: 2,
  };

  function repeatersChip(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('button').find((button) => button.text().includes('Repeaters'));
  }

  it('should flip aria-pressed and switch hide/show labels', async () => {
    const settings = { ...defaultSettings };
    const wrapper = mount(MapLayerChips, {
      props: { settings, counts: defaultCounts },
      global: {
        components: { UTooltip, MapLayerShapeIcon },
      },
    });
    const repeaters = repeatersChip(wrapper);

    expect(repeaters?.attributes('aria-pressed')).toBe('true');
    expect(repeaters?.attributes('aria-label')).toBe('Hide Repeaters');
    expect(wrapper.find('[data-test="tooltip"][data-text="Hide Repeaters"]').exists()).toBe(true);
    expect(repeaters?.text()).toContain('3');

    await repeaters?.trigger('click');
    await wrapper.setProps({ settings: { ...settings, repeaters: false } });

    expect(repeaters?.attributes('aria-pressed')).toBe('false');
    expect(repeaters?.attributes('aria-label')).toBe('Show Repeaters');
    expect(wrapper.find('[data-test="tooltip"][data-text="Show Repeaters"]').exists()).toBe(true);
  });

  it('should move focus with ArrowRight across chip buttons', async () => {
    const wrapper = mount(MapLayerChips, {
      props: { settings: defaultSettings, counts: defaultCounts },
      global: {
        components: { UTooltip, MapLayerShapeIcon },
      },
    });
    const buttons = wrapper.findAll('button');

    expect(buttons[0]!.attributes('tabindex')).toBe('0');
    expect(buttons[1]!.attributes('tabindex')).toBe('-1');

    await wrapper.find('[role="toolbar"]').trigger('keydown', { key: 'ArrowRight' });
    expect(buttons[1]!.attributes('tabindex')).toBe('0');
    expect(buttons[0]!.attributes('tabindex')).toBe('-1');
  });

  it('should render a shape icon for every layer control', () => {
    const shapes = MAP_PAGE_LAYER_CONTROLS.map((control) => mapLayerShape(control.key));
    const unique = new Set(shapes);

    expect(unique.size).toBe(MAP_PAGE_LAYER_CONTROLS.length);
  });
});
