// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef, watch, watchEffect } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vueuse/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vueuse/core')>();
  const { ref: vueRef } = await import('vue');

  return {
    ...actual,
    useElementSize: () => ({
      width: vueRef(300),
      height: vueRef(0),
    }),
  };
});

import AppPageHeader from '../../app/components/AppPageHeader.vue';

describe('AppPageHeader compact slots', () => {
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

  it('should pass compact true to secondary and primary slots below 32rem and 22rem', async () => {
    const wrapper = mount(AppPageHeader, {
      props: {
        title: 'Radio',
        icon: 'i-lucide-radio',
      },
      slots: {
        secondary: '<span data-test="secondary-compact">{{ compact }}</span>',
        primary: '<span data-test="primary-compact">{{ compact }}</span>',
      },
      global: {
        stubs: {
          UIcon: true,
          UBadge: true,
          UTooltip: { template: '<span><slot /></span>' },
          HelpTooltip: true,
          ConnectionStatusBadge: true,
        },
      },
    });

    await nextTick();

    expect(wrapper.find('[data-test="secondary-compact"]').text()).toBe('true');
    expect(wrapper.find('[data-test="primary-compact"]').text()).toBe('true');
  });
});
