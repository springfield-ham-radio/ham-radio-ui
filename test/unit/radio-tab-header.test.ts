// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RadioTabHeader from '../../app/components/RadioTabHeader.vue';
import { catSubTabs } from '../../app/utils/debug-sub-tabs.ts';
import { healRadioTabModel } from '../../app/utils/radio-tab-header.ts';

describe('debug cat sub-tabs', () => {
  it('should hide Debug when show debug tabs is off', () => {
    expect(catSubTabs(false).map((item) => item.value)).toEqual(['control']);
    expect(catSubTabs(true).map((item) => item.value)).toEqual(['control', 'debug']);
  });
});

describe('healRadioTabModel', () => {
  it('should fall back to the first tab when the active value is missing', () => {
    const tabs = catSubTabs(false);

    expect(healRadioTabModel('debug', tabs)).toBe('control');
    expect(healRadioTabModel('control', tabs)).toBe('control');
  });
});

describe('RadioTabHeader', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountHeader(props: Record<string, unknown> = {}) {
    return mount(RadioTabHeader, {
      props: {
        status: 'TH-D74 · /dev/tty.usbserial-A1B2',
        badge: { label: 'Connected', color: 'success', icon: 'i-lucide-cable' },
        ...props,
      },
      global: {
        stubs: {
          UIcon: true,
          UBadge: true,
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

  it('should hide the sub-tab row when fewer than two tabs are provided', () => {
    const wrapper = mountHeader({ tabs: catSubTabs(false) });

    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(false);
  });

  it('should render the sub-tab row when Debug is enabled', () => {
    const wrapper = mountHeader({
      tabs: catSubTabs(true),
      tab: 'control',
    });

    expect(wrapper.find('[data-test="sub-tabs"]').exists()).toBe(true);
  });

  it('should self-heal the tab model when Debug disappears', async () => {
    const tab = ref('debug');
    const wrapper = mount(RadioTabHeader, {
      props: {
        status: 'Status',
        tabs: catSubTabs(true),
        tab: tab.value,
        'onUpdate:tab': (value: string) => {
          tab.value = value;
        },
      },
      global: {
        stubs: {
          UIcon: true,
          UBadge: true,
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

  it('should expose the badge slot', () => {
    const wrapper = mount(RadioTabHeader, {
      props: { status: 'Ok' },
      slots: {
        badge: '<span data-test="custom-badge">Custom</span>',
      },
      global: {
        stubs: {
          UIcon: true,
          UButton: true,
          UTabs: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });

    expect(wrapper.find('[data-test="custom-badge"]').exists()).toBe(true);
    expect(wrapper.findComponent({ name: 'UBadge' }).exists()).toBe(false);
  });
});
