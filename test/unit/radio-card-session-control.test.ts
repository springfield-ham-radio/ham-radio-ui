// @vitest-environment happy-dom
import { computed, ref, toValue, type Ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catCardConnectionStatus } from '../../app/utils/radio-card-cat-status.ts';

const useStateStore = vi.hoisted(() => new Map<string, Ref<unknown>>());

vi.hoisted(() => {
  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!useStateStore.has(key)) {
      useStateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
    }

    return useStateStore.get(key)!;
  });
});

import RadioCardSessionControl from '../../app/components/RadioCardSessionControl.vue';
import { setRadioWorkspaceTab } from '../../app/composables/useRadioWorkspaceTab';

const liveRadios = ref<Array<{ port: string }>>([]);
const connecting = ref(false);
const error = ref<string | null>(null);

describe('RadioCardSessionControl', () => {
  beforeEach(() => {
    useStateStore.clear();
    liveRadios.value = [];
    connecting.value = false;
    error.value = null;

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('toValue', toValue);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useState', (key: string, init?: () => unknown) =>
      ref(typeof init === 'function' ? init() : undefined),
    );

    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'tm-d710a', manufacturer: 'Kenwood', name: 'TM-D710A' },
          serialConfig: {},
          capabilities: { liveControl: true },
          cat: { protocol: 'kenwood' },
        },
      ]),
      menuCaptureActive: (id: string) => id === 'capture-card',
      cancelTransfer: vi.fn(),
      progressOpen: ref(false),
      progressKind: ref(undefined),
      transferInFlight: ref(false),
    }));

    vi.stubGlobal('useRadioBoard', () => ({
      cardById: (id: string) => (id === 'radio-a' ? { catPort: '/dev/ttyUSB0' } : { catPort: undefined }),
      setCatPort: vi.fn(),
    }));

    vi.stubGlobal('useSavedRadios', () => ({
      radioById: (id: string) =>
        id === 'radio-a'
          ? { id, name: 'A', model: 'tm-d710a', serialPort: '/dev/ttyUSB0', baudRate: 19200 }
          : id === 'radio-b'
            ? { id, name: 'B', model: 'tm-d710a', serialPort: '/dev/ttyUSB0', baudRate: 19200 }
            : undefined,
      rememberSavedRadioPort: vi.fn(),
    }));

    vi.stubGlobal('useCat', () => ({
      liveRadios,
      connecting,
      error,
      connect: vi.fn(),
      disconnect: vi.fn(),
      lockedPorts: ref([]),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountControl(radioId: string, tab = 'cat') {
    setRadioWorkspaceTab(radioId, tab);

    return mount(RadioCardSessionControl, {
      props: { radioId, radioModel: 'tm-d710a' },
      global: {
        stubs: {
          ConnectionStatusBadge: {
            template: '<span data-test="badge" />',
          },
          HelpTooltip: true,
          UButton: {
            props: ['label', 'ariaLabel'],
            template: '<button data-test="action" :data-label="label || ariaLabel" />',
          },
          UTooltip: { template: '<span><slot /></span>' },
          RadioPortDialog: true,
        },
      },
    });
  }

  it('should hide Connect on aprs and packet but show on cat and channels', () => {
    expect(mountControl('radio-a', 'aprs').find('[data-test="action"]').exists()).toBe(false);
    expect(mountControl('radio-a', 'packet').find('[data-test="action"]').exists()).toBe(false);
    expect(mountControl('radio-a', 'cat').find('[data-test="action"]').attributes('data-label')).toBe('Connect');
    expect(mountControl('radio-a', 'channels').find('[data-test="action"]').attributes('data-label')).toBe('Connect');
  });

  it('should show Stop session on any tab while menu capture is active', () => {
    setRadioWorkspaceTab('capture-card', 'channels');
    const wrapper = mountControl('capture-card', 'channels');
    expect(wrapper.find('[data-test="action"]').attributes('data-label')).toBe('Stop session');
  });

  it('should scope live sessions to the bound catPort only', () => {
    liveRadios.value = [{ port: '/dev/ttyUSB0' } as never];

    setRadioWorkspaceTab('radio-a', 'cat');
    expect(mountControl('radio-a', 'cat').find('[data-test="badge"]').exists()).toBe(true);

    setRadioWorkspaceTab('radio-b', 'cat');
    expect(mountControl('radio-b', 'cat').find('[data-test="badge"]').exists()).toBe(false);
  });

});

describe('catCardConnectionStatus helpers', () => {
  it('should expose connectionCount for unbound multi-session cards', () => {
    expect(
      catCardConnectionStatus({
        menuCaptureActive: false,
        cardHasRadioId: false,
        visibleLiveCount: 2,
        connectingForCard: false,
        connectFailedForCard: false,
      })?.label,
    ).toBe('2 connected');
  });
});