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
    trailingIcon: { type: String, default: undefined },
  },
  template: `
    <button type="button" v-bind="$attrs">
      <slot name="leading" />
      <span v-if="label">{{ label }}</span>
      <span v-if="trailingIcon" data-test="trailing-icon" :data-icon="trailingIcon" />
    </button>
  `,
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

  function repeatersChip(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('button').find((button) => button.text().includes('Repeaters'));
  }

  it('should flip aria-pressed and switch hide/show labels and eye icons', async () => {
    const settings = { ...defaultSettings };
    const wrapper = mount(MapLayerChips, {
      props: { settings },
      global: {
        components: { UButton, UTooltip },
      },
    });
    const repeaters = repeatersChip(wrapper);

    expect(repeaters?.attributes('aria-pressed')).toBe('true');
    expect(repeaters?.attributes('aria-label')).toBe('Hide Repeaters');
    expect(wrapper.find('[data-test="tooltip"][data-text="Hide Repeaters"]').exists()).toBe(true);
    expect(repeaters?.find('[data-icon="i-lucide-eye"]').exists()).toBe(true);
    expect(repeaters?.text()).toContain('Repeaters');

    await repeaters?.trigger('click');
    await wrapper.setProps({ settings: { ...settings, repeaters: false } });

    expect(repeaters?.attributes('aria-pressed')).toBe('false');
    expect(repeaters?.attributes('aria-label')).toBe('Show Repeaters');
    expect(wrapper.find('[data-test="tooltip"][data-text="Show Repeaters"]').exists()).toBe(true);
    expect(repeaters?.find('[data-icon="i-lucide-eye-off"]').exists()).toBe(true);
  });

  it('should move focus with ArrowRight across chip buttons', async () => {
    const wrapper = mount(MapLayerChips, {
      props: { settings: defaultSettings },
      global: {
        components: { UButton, UTooltip },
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
