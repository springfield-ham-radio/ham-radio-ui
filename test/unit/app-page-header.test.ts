// @vitest-environment happy-dom
import { computed, defineComponent, nextTick, ref, useTemplateRef, watch, watchEffect } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vueuse/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vueuse/core')>();
  const { ref: vueRef } = await import('vue');

  return {
    ...actual,
    useElementSize: () => ({
      width: vueRef(800),
      height: vueRef(0),
    }),
  };
});

import AppPageHeader from '../../app/components/AppPageHeader.vue';
import { pageHeaderBandClass, pageHeaderTintClass } from '../../app/utils/header-ui.ts';

describe('AppPageHeader', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('watchEffect', watchEffect);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountHeader(options: { slots?: Record<string, string>; props?: Record<string, unknown> } = {}) {
    return mount(AppPageHeader, {
      props: {
        title: 'Radio',
        icon: 'i-lucide-radio',
        subtitle: '2 open · 1 connected',
        help: 'Help text',
        ...options.props,
      },
      slots: options.slots,
      global: {
        stubs: {
          UIcon: true,
          UBadge: true,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
          HelpTooltip: true,
          ConnectionStatusBadge: true,
        },
      },
    });
  }

  it('should render title, subtitle, and slotted actions', () => {
    const wrapper = mountHeader({
      slots: {
        secondary: '<span data-test="secondary">Secondary</span>',
        primary: '<span data-test="primary">Primary</span>',
      },
    });

    expect(wrapper.find('h2').text()).toBe('Radio');
    expect(wrapper.text()).toContain('2 open · 1 connected');
    expect(wrapper.find('[data-test="secondary"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="primary"]').exists()).toBe(true);
  });

  it('should hide the nav row when the nav slot is empty', () => {
    const wrapper = mountHeader();

    expect(wrapper.find('[data-test="page-nav-row"]').exists()).toBe(false);
  });

  it('should render the nav row when the nav slot has content', () => {
    const wrapper = mountHeader({
      slots: {
        nav: '<nav data-test="page-nav">Pills</nav>',
      },
    });

    expect(wrapper.find('[data-test="page-nav-row"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="page-nav"]').exists()).toBe(true);
  });

  it('should use the faint page header tint and not the old accent rule', () => {
    expect(pageHeaderBandClass).toContain(pageHeaderTintClass);

    const wrapper = mountHeader();
    const html = wrapper.html();

    expect(html).not.toMatch(/w-\[168px\]/);
    expect(html).not.toContain('bg-gradient-to-r from-primary');
    expect(wrapper.find('header').classes().join(' ')).toContain('isolate');
  });

  it('should drop the nav row when the nav slot is removed after mount', async () => {
    const showNav = ref(true);
    const wrapper = mount(
      defineComponent({
        components: { AppPageHeader },
        setup() {
          return { showNav };
        },
        template: `
          <AppPageHeader title="Radio" icon="i-lucide-radio">
            <template v-if="showNav" #nav><nav data-test="page-nav">Pills</nav></template>
          </AppPageHeader>
        `,
      }),
      {
        global: {
          stubs: {
            UIcon: true,
            UBadge: true,
            UTooltip: { template: '<span><slot /></span>' },
            HelpTooltip: true,
            ConnectionStatusBadge: true,
          },
        },
      },
    );

    expect(wrapper.find('[data-test="page-nav-row"]').exists()).toBe(true);

    showNav.value = false;
    await nextTick();

    expect(wrapper.find('[data-test="page-nav-row"]').exists()).toBe(false);
  });
});
