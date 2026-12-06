// @vitest-environment happy-dom
import { computed, defineComponent, ref, useTemplateRef } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MapLayerChips from '../../app/components/MapLayerChips.vue';
import { MAP_PAGE_LAYER_CONTROLS, mapLayerChipSwatch } from '../../app/utils/map-page-settings';

const UButton = defineComponent({
  name: 'UButton',
  inheritAttrs: false,
  props: {
    label: { type: String, default: undefined },
  },
  template: `
    <button type="button" v-bind="$attrs">
      <slot name="leading" />
      <span v-if="label">{{ label }}</span>
      <slot />
    </button>
  `,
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
    channels: true,
    log: false,
    aprs: false,
    stations: false,
    trips: false,
  };

  it('should flip aria-pressed when a chip is clicked', async () => {
    const settings = { ...defaultSettings };
    const wrapper = mount(MapLayerChips, {
      props: { settings },
      global: {
        components: { UButton },
      },
    });
    const repeaters = wrapper.findAll('button').find((button) => button.text().includes('Repeaters'));

    expect(repeaters?.attributes('aria-pressed')).toBe('true');

    await repeaters?.trigger('click');
    const emitted = wrapper.emitted('toggle')?.[0];
    expect(emitted).toEqual(['repeaters', false]);
    await wrapper.setProps({ settings: { ...settings, repeaters: false } });
    expect(repeaters?.attributes('aria-pressed')).toBe('false');
  });

  it('should move focus with ArrowRight across chip buttons', async () => {
    const wrapper = mount(MapLayerChips, {
      props: { settings: defaultSettings },
      global: {
        components: { UButton },
      },
    });
    const buttons = wrapper.findAll('button');

    expect(buttons[0]!.attributes('tabindex')).toBe('0');
    expect(buttons[1]!.attributes('tabindex')).toBe('-1');

    await wrapper.find('[role="toolbar"]').trigger('keydown', { key: 'ArrowRight' });
    expect(buttons[1]!.attributes('tabindex')).toBe('0');
    expect(buttons[0]!.attributes('tabindex')).toBe('-1');
  });

  it('should use distinct swatch colours for all six layers', () => {
    const colors = MAP_PAGE_LAYER_CONTROLS.map((control) => mapLayerChipSwatch(control.key));
    const unique = new Set(colors);

    expect(unique.size).toBe(MAP_PAGE_LAYER_CONTROLS.length);
    expect(colors).not.toContain('#64748b');
  });
});
