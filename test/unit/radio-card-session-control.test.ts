// @vitest-environment happy-dom
import { computed, defineComponent, nextTick, ref, toValue, type Ref } from 'vue';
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

import HelpTooltip from '../../app/components/HelpTooltip.vue';
import RadioCardSessionControl from '../../app/components/RadioCardSessionControl.vue';
import { useRadioWorkspaceTab } from '../../app/composables/useRadioWorkspaceTab';
import {
  HELP_TOOLTIP_CONTENT_TEST_ID,
  createHelpTooltipUTooltipStub,
} from '../helpers/help-tooltip-utooltip-stub';
import { CAT_SESSION_HELP } from '../../app/utils/radio-card-cat-status.ts';

const liveRadios = ref<Array<{ port: string }>>([]);
const connecting = ref(false);
const error = ref<string | null>(null);

describe('RadioCardSessionControl', () => {
  const catPorts = ref<Record<string, string>>({});
  let setCatPort = vi.fn();
  let connect = vi.fn();

  beforeEach(() => {
    useStateStore.clear();
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (!useStateStore.has(key)) {
        useStateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
      }

      return useStateStore.get(key)!;
    });
    liveRadios.value = [];
    connecting.value = false;
    error.value = null;
    catPorts.value = {};

    setCatPort = vi.fn((id: string, port: string | undefined) => {
      if (port === undefined) {
        const next = { ...catPorts.value };
        delete next[id];
        catPorts.value = next;
      } else {
        catPorts.value = { ...catPorts.value, [id]: port };
      }
    });

    connect = vi.fn(async (port: string) => {
      liveRadios.value = [{ port } as never];
    });

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('toValue', toValue);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onUnmounted', vi.fn());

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
      cardById: (id: string) => ({ catPort: catPorts.value[id] }),
      setCatPort,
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
      connect,
      disconnect: vi.fn(),
      lockedPorts: ref([]),
    }));

    vi.stubGlobal('useAprs', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      lockedPorts: ref([]),
      watchCard: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }));
    vi.stubGlobal('useAprsHost', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      watchCard: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }));
    vi.stubGlobal('useAprsTncMode', () => ({
      requestedModes: ref({}),
      setSelectedMode: vi.fn(),
    }));
    vi.stubGlobal('useRoute', () => ({ query: {} }));
  });

  function mountControl(radioId: string, tab = 'cat') {
    const { setRadioWorkspaceTab } = useRadioWorkspaceTab();
    setRadioWorkspaceTab(radioId, tab);

    return mount(RadioCardSessionControl, {
      props: { radioId, radioModel: 'tm-d710a' },
      global: {
        stubs: {
          ConnectionStatusBadge: defineComponent({
            props: ['status'],
            template: '<span data-test="badge">{{ status?.detail }}</span>',
          }),
          HelpTooltip: true,
          UButton: {
            props: ['label', 'ariaLabel'],
            template: '<button data-test="action" :data-label="label || ariaLabel" @click="$emit(\'click\')" />',
          },
          UTooltip: { template: '<span><slot /></span>' },
          USwitch: true,
          UDropdownMenu: { template: '<span><slot /></span>' },
          UModal: true,
          RadioPortDialog: defineComponent({
            props: ['open'],
            emits: ['confirm', 'update:open'],
            template:
              '<button data-test="port-confirm" @click="$emit(\'confirm\', \'/dev/ttyUSB0\')" />',
          }),
        },
      },
    });
  }

  it('should show Connect on session tabs and Connect · CAT on channels', () => {
    expect(mountControl('radio-a', 'aprs').find('[data-test="action"]').attributes('data-label')).toBe('Connect');
    expect(mountControl('radio-a', 'packet').find('[data-test="action"]').attributes('data-label')).toBe('Connect');
    expect(mountControl('radio-a', 'cat').find('[data-test="action"]').attributes('data-label')).toBe('Connect');
    expect(mountControl('radio-a', 'channels').find('[data-test="action"]').attributes('data-label')).toBe('Connect');
  });

  it('should hide Connect on clone-only radios', () => {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'baofeng-uv5r', manufacturer: 'Baofeng', name: 'UV-5R' },
          serialConfig: {},
          capabilities: { liveControl: false },
        },
      ]),
      menuCaptureActive: () => false,
      cancelTransfer: vi.fn(),
      progressOpen: ref(false),
      progressKind: ref(undefined),
      transferInFlight: ref(false),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: (id: string) =>
        id === 'clone-1'
          ? {
              id,
              name: 'UV',
              model: 'baofeng-uv5r',
              serialPort: '/dev/ttyUSB0',
              baudRate: 9600,
            }
          : undefined,
      rememberSavedRadioPort: vi.fn(),
    }));

    const { setRadioWorkspaceTab } = useRadioWorkspaceTab();
    setRadioWorkspaceTab('clone-1', 'channels');
    expect(mountControl('clone-1', 'channels').find('[data-test="action"]').exists()).toBe(false);
  });

  it('should show Stop session on any tab while menu capture is active', () => {
    const { setRadioWorkspaceTab } = useRadioWorkspaceTab();
    setRadioWorkspaceTab('capture-card', 'channels');
    const wrapper = mountControl('capture-card', 'channels');
    expect(wrapper.find('[data-test="action"]').attributes('data-label')).toBe('Stop session');
  });

  it('should scope live sessions to the bound catPort only', () => {
    catPorts.value = { 'radio-a': '/dev/ttyUSB0' };
    liveRadios.value = [{ port: '/dev/ttyUSB0' } as never];

    const { setRadioWorkspaceTab } = useRadioWorkspaceTab();
    setRadioWorkspaceTab('radio-a', 'cat');
    expect(mountControl('radio-a', 'cat').find('[data-test="badge"]').text()).toBe('CAT');

    setRadioWorkspaceTab('radio-b', 'cat');
    expect(mountControl('radio-b', 'cat').find('[data-test="badge"]').exists()).toBe(false);
  });

  it('should bind catPort and show Connected · CAT after a successful connect', async () => {
    const { setRadioWorkspaceTab } = useRadioWorkspaceTab();
    setRadioWorkspaceTab('radio-a', 'cat');
    const wrapper = mountControl('radio-a', 'cat');

    await wrapper.find('[data-test="action"]').trigger('click');
    await nextTick();
    await wrapper.find('[data-test="port-confirm"]').trigger('click');
    await nextTick();

    expect(connect).toHaveBeenCalled();
    expect(setCatPort).toHaveBeenCalledWith('radio-a', '/dev/ttyUSB0');
    expect(wrapper.find('[data-test="badge"]').text()).toBe('CAT');
  });

  it('should open the card name row session help on click when CAT is connected', async () => {
    catPorts.value = { 'radio-a': '/dev/ttyUSB0' };
    liveRadios.value = [{ port: '/dev/ttyUSB0' } as never];

    const { setRadioWorkspaceTab } = useRadioWorkspaceTab();
    setRadioWorkspaceTab('radio-a', 'cat');

    const wrapper = mount(RadioCardSessionControl, {
      props: { radioId: 'radio-a', radioModel: 'tm-d710a' },
      global: {
        components: { HelpTooltip },
        stubs: {
          ConnectionStatusBadge: defineComponent({
            props: ['status'],
            template: '<span data-test="badge">{{ status?.detail }}</span>',
          }),
          UButton: {
            props: ['label', 'ariaLabel'],
            template: '<button data-test="action" :data-label="label || ariaLabel" @click="$emit(\'click\')" />',
          },
          UIcon: true,
          UDropdownMenu: true,
          UTooltip: createHelpTooltipUTooltipStub(),
          RadioPortDialog: true,
        },
      },
    });

    const helpButton = wrapper.find('button[aria-label*="Live control for this radio"]');
    expect(helpButton.exists()).toBe(true);
    expect(wrapper.find(`[data-testid="${HELP_TOOLTIP_CONTENT_TEST_ID}"]`).exists()).toBe(false);

    await helpButton.trigger('click');
    await nextTick();

    expect(wrapper.find(`[data-testid="${HELP_TOOLTIP_CONTENT_TEST_ID}"]`).exists()).toBe(true);
    expect(wrapper.text()).toContain(CAT_SESSION_HELP);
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

