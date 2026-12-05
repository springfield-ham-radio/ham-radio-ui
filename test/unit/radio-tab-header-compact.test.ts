// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vueuse/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vueuse/core')>();
  const { ref } = await import('vue');

  return {
    ...actual,
    useElementSize: () => ({
      width: ref(280),
      height: ref(0),
    }),
  };
});

import RadioTabHeader from '../../app/components/RadioTabHeader.vue';

describe('RadioTabHeader compact actions', () => {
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

  it('should pass compact true to the actions slot on a narrow header', async () => {
    const wrapper = mount(RadioTabHeader, {
      props: { status: 'Ok' },
      slots: {
        actions: '<span data-test="compact">{{ compact }}</span>',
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

    await nextTick();

    expect(wrapper.find('[data-test="compact"]').text()).toBe('true');
  });
});
