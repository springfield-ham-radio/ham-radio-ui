// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RadioTabToolbar from '../../app/components/RadioTabToolbar.vue';
import { catSubTabs } from '../../app/utils/debug-sub-tabs.ts';
import { healRadioTabModel } from '../../app/utils/radio-tab-header.ts';

describe('healRadioTabModel', () => {
  it('should fall back to the first tab when the active value is missing', () => {
    const tabs = catSubTabs(false);

    expect(healRadioTabModel('debug', tabs)).toBe('control');
    expect(healRadioTabModel('control', tabs)).toBe('control');
  });
});

describe('RadioTabToolbar', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useSlots', () => ({}));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountToolbar(props: Record<string, unknown> = {}) {
    return mount(RadioTabToolbar, {
      props,
      global: {
        stubs: {
          UIcon: true,
          UButton: true,
          UTabs: {
            template: '<div data-test="sub-tabs" />',
          },
          UTooltip: { template: '<span><slot /></span>' },
          HelpTooltip: true,
        },
      },
    });
  }

  it('should not render when there are no pills and no status', () => {
    const wrapper = mountToolbar({ tabs: catSubTabs(false) });

    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(false);
    expect(wrapper.html()).toBe('<!--v-if-->');
  });

  it('should render pills when Debug is enabled', () => {
    const wrapper = mountToolbar({
      tabs: catSubTabs(true),
      tab: 'control',
    });

    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(true);
  });

  it('should self-heal the tab model when Debug disappears', async () => {
    const tab = ref('debug');
    const wrapper = mount(RadioTabToolbar, {
      props: {
        tabs: catSubTabs(true),
        tab: tab.value,
        'onUpdate:tab': (value: string) => {
          tab.value = value;
        },
      },
      global: {
        stubs: {
          UIcon: true,
          UButton: true,
          UTabs: true,
          UTooltip: { template: '<span><slot /></span>' },
          HelpTooltip: true,
        },
      },
    });

    await wrapper.setProps({ tabs: catSubTabs(false) });
    await nextTick();

    expect(tab.value).toBe('control');
  });
});
