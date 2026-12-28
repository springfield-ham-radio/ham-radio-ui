// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef, watch, watchEffect } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppPage from '../../app/components/AppPage.vue';
import AppUnifiedPageHeader from '../../app/components/shell/AppUnifiedPageHeader.vue';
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

describe('v4 app shell mount', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useScrolledShadow', useScrolledShadow);
    vi.stubGlobal('watchEffect', watchEffect);
    vi.stubGlobal('useTimeDisplay', () => ({
      headerClock: computed(() => false),
      headerClockSeconds: computed(() => false),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders AppUnifiedPageHeader when registered by file name', () => {
    const wrapper = mount(AppPage, {
      props: { page: 'radio', title: 'Radio' },
      slots: { default: '<p data-test="body">Body</p>' },
      global: {
        components: { AppUnifiedPageHeader },
        stubs: {
          UIcon: true,
          UBadge: true,
          UTooltip: true,
          HelpTooltip: true,
          ConnectionStatusBadge: true,
        },
      },
    });

    expect(wrapper.find('[data-test="unified-page-header"]').exists()).toBe(true);
  });
});
