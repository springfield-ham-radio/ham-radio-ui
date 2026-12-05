// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AprsConnectionBar from '../../app/components/AprsConnectionBar.vue';

describe('AprsConnectionBar radio tab header', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onUnmounted', vi.fn());
    vi.stubGlobal('useRoute', () => ({ query: {} }));

    vi.stubGlobal('useAprs', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      lockedPorts: ref({}),
      watchCard: vi.fn(),
    }));
    vi.stubGlobal('useAprsHost', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      watchCard: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({ radioById: () => undefined }));
    vi.stubGlobal('useRadio', () => ({ configurations: ref([]) }));
    vi.stubGlobal('useAprsTncMode', () => ({
      requestedModes: ref({}),
      setSelectedMode: vi.fn(),
    }));
    vi.stubGlobal('useState', () => ref({}));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('forwards tabs and v-model:tab to RadioTabHeader', () => {
    const tabs = [
      { label: 'Monitor', value: 'monitor' },
      { label: 'Terminal', value: 'terminal' },
    ];

    const wrapper = mount(AprsConnectionBar, {
      props: {
        tabs,
        tab: 'monitor',
      },
      global: {
        stubs: {
          RadioTabHeader: {
            name: 'RadioTabHeader',
            props: ['tabs', 'tab', 'status', 'help', 'badge', 'scrolled'],
            template: '<div data-test="radio-tab-header" />',
          },
          UButton: true,
          UFieldGroup: { template: '<span><slot /></span>' },
          UDropdownMenu: true,
          UTooltip: { template: '<span><slot /></span>' },
          NuxtLink: true,
        },
      },
    });

    const headerVm = wrapper.findComponent({ name: 'RadioTabHeader' });
    expect(headerVm.props('tabs')).toEqual(tabs);
    expect(headerVm.props('tab')).toBe('monitor');
  });
});
