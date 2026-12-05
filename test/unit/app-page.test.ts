// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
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

describe('AppPage', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useScrolledShadow', useScrolledShadow);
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
                <slot name="nav" />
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
        nav: '<nav data-test="nav">Nav</nav>',
      },
    );

    expect(wrapper.find('[data-test="secondary"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="nav"]').exists()).toBe(true);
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
  const wrapper = mount(AppPage, {
      props: {
        page: 'radio',
        body: 'fill',
        scrolled: true,
      },
      slots: { default: '<p data-test="body">Body</p>' },
      global: {
        stubs: {
          AppPageHeader: {
            template: '<div data-test="header" :data-scrolled="scrolled" />',
            props: ['scrolled'],
          },
        },
      },
    });

    await nextTick();
    expect(wrapper.find('[data-test="header"]').attributes('data-scrolled')).toBe('true');
  });
});