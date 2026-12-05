// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConnectionStatusBadge from '../../app/components/ConnectionStatusBadge.vue';

describe('ConnectionStatusBadge', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountBadge(props: Record<string, unknown> = {}) {
    return mount(ConnectionStatusBadge, {
      props: {
        status: { state: 'connected', detail: 'CAT' },
        ...props,
      },
      global: {
        stubs: {
          UBadge: {
            inheritAttrs: true,
            template: '<span data-test="badge" v-bind="$attrs"><slot /></span>',
          },
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
    });
  }

  it('should show the label in the default variant', () => {
    const wrapper = mountBadge();

    expect(wrapper.text()).toContain('Connected · CAT');
    expect(wrapper.find('[aria-live="polite"]').exists()).toBe(true);
  });

  it('should use icon-only semantics in compact mode', () => {
    const wrapper = mountBadge({ variant: 'compact' });

    expect(wrapper.find('[data-test="badge"]').attributes('role')).toBe('img');
    expect(wrapper.find('[data-test="badge"]').attributes('aria-label')).toContain('Connected · CAT');
    expect(wrapper.find('[role="status"]').text()).toContain('Connected · CAT');
    expect(wrapper.find('[role="status"]').classes()).toContain('sr-only');
  });

  it('should omit live regions when live is false', () => {
    const wrapper = mountBadge({ live: false });

    expect(wrapper.find('[aria-live="polite"]').exists()).toBe(false);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });
});
