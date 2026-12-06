// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef, watch, watchEffect } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';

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

import AppPage from '../../app/components/AppPage.vue';
import AppPageHeader from '../../app/components/AppPageHeader.vue';

describe('AppPage', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useScrolledShadow', useScrolledShadow);
    vi.stubGlobal('watchEffect', watchEffect);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountPage(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
    return mount(AppPage, {
      props: {
        page: 'radio',
        ...props,
      },
      slots: {
        default: '<p data-test="body">Body</p>',
        ...slots,
      },
      global: {
        stubs: {
          AppPageHeader: {
            template: `
              <div data-test="header" :data-scrolled="scrolled">
                <slot name="secondary" :compact="false" />
              </div>
            `,
            props: ['title', 'icon', 'subtitle', 'help', 'badge', 'scrolled'],
          },
          UIcon: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });
  }

  it('should forward header slots to AppPageHeader', () => {
    const wrapper = mountPage(
      {},
      {
        secondary: '<span data-test="secondary">Actions</span>',
      },
    );

    expect(wrapper.find('[data-test="secondary"]').exists()).toBe(true);
  });

  it('should set the scroll shadow on body scroll when body is scroll', async () => {
    const wrapper = mountPage({ body: 'scroll' });
    const pane = wrapper.find('[data-test="body"]').element.parentElement as HTMLElement;

    pane.scrollTop = 10;
    pane.dispatchEvent(new Event('scroll'));
    await nextTick();

    expect(wrapper.find('[data-test="header"]').attributes('data-scrolled')).toBe('true');
  });

  it('should honor the scrolled prop when body is fill', async () => {
    const wrapper = mountPage({ body: 'fill', scrolled: true });

    await nextTick();
    expect(wrapper.find('[data-test="header"]').attributes('data-scrolled')).toBe('true');
  });

  it('should not expose a page-nav row in the header when a nav slot is passed', () => {
    const wrapper = mount(AppPage, {
      props: { page: 'radio' },
      slots: {
        default: '<p>Body</p>',
        nav: '<nav data-test="page-nav">x</nav>',
      },
      global: {
        components: { AppPageHeader },
        stubs: {
          UIcon: true,
          UBadge: true,
          UTooltip: { template: '<span><slot /></span>' },
          HelpTooltip: true,
          ConnectionStatusBadge: true,
        },
      },
    });

    expect(wrapper.find('[data-test="page-nav-row"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="page-nav"]').exists()).toBe(false);
  });
});
