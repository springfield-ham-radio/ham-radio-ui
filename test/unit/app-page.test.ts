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
import AppUnifiedPageHeader from '../../app/components/shell/AppUnifiedPageHeader.vue';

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
          AppUnifiedPageHeader: {
            template: `
              <div data-test="header">
                <slot name="breadcrumb" />
                <slot name="secondary" :compact="false" />
              </div>
            `,
            props: ['title', 'help', 'badge', 'connection'],
          },
          UIcon: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
        },
      },
    });
  }

  it('should forward header slots to AppUnifiedPageHeader', () => {
    const wrapper = mountPage(
      {},
      {
        secondary: '<span data-test="secondary">Actions</span>',
      },
    );

    expect(wrapper.find('[data-test="secondary"]').exists()).toBe(true);
  });

  it('should keep body scroll handling on the page pane', async () => {
    const wrapper = mountPage({ body: 'scroll' });
    const pane = wrapper.find('[data-test="body"]').element.parentElement as HTMLElement;

    pane.scrollTop = 10;
    pane.dispatchEvent(new Event('scroll'));
    await nextTick();

    expect(pane.scrollTop).toBe(10);
  });
});
