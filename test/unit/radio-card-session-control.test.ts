// @vitest-environment happy-dom
import { computed, defineComponent, nextTick, reactive, ref, toValue, type Ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aprsCardConnectionKey } from '../../app/composables/aprs-card-connection-context';
import { useAprsCardConnection } from '../../app/composables/useAprsCardConnection';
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

const monitorConnect = vi.fn();
const hostConnect = vi.fn();

describe('RadioCardSessionControl', () => {
  const catPorts = ref<Record<string, string>>({});
  let setCatPort = vi.fn();
  let connect = vi.fn();
  let setSelectedMode = vi.fn();

  const d710Config = {
    id: { model: 'tm-d710a', manufacturer: 'Kenwood', name: 'TM-D710A' },
    serialConfig: {},
    capabilities: { liveControl: true },
    cat: { protocol: 'kenwood' },
    aprs: { passive: {}, host: { link: { entry: 'manual' } } },
  };

  beforeEach(() => {
    useStateStore.clear();
    monitorConnect.mockReset();
    hostConnect.mockReset();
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

    setSelectedMode = vi.fn();

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('toValue', toValue);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onUnmounted', vi.fn());
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([d710Config]),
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
        id === 'radio-a' || id === 'radio-b'
          ? {
              id,
              name: id === 'radio-a' ? 'A' : 'B',
              model: 'tm-d710a',
              serialPort: '/dev/ttyUSB0',
              aprsSerialPort: '/dev/ttyUSB1',
              baudRate: 19200,
            }
          : id === 'cat-only'
            ? {
                id,
                name: 'CAT',
                model: 'th-d74',
                serialPort: '/dev/ttyUSB0',
                baudRate: 19200,
              }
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
      connect: monitorConnect,
      disconnect: vi.fn(),
    }));
    vi.stubGlobal('useAprsHost', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      watchCard: vi.fn(),
      connect: hostConnect,
      disconnect: vi.fn(),
    }));
    vi.stubGlobal('useAprsTncMode', () => ({
      requestedModes: ref({ 'radio-a': 'passive' }),
      setSelectedMode,
    }));
    vi.stubGlobal('useRoute', () => ({ query: {} }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const buttonStub = defineComponent({
    props: ['label', 'ariaLabel', 'disabled', 'loading'],
    template:
      '<button data-test="action" :data-disabled="String(disabled)" :data-loading="String(loading)" :data-label="label || ariaLabel" @click="$emit(\'click\')" />',
  });

  const switchStub = defineComponent({
    props: ['modelValue', 'disabled', 'label'],
    emits: ['update:modelValue'],
    methods: {
      onInput(event: Event) {
        const target = event.target;

        if (target instanceof HTMLInputElement) {
          this.$emit('update:modelValue', target.checked);
        }
      },
    },
    template:
      '<input type="checkbox" data-test="monitor-only" :checked="modelValue" :disabled="disabled" @change="onInput" />',
  });

  function radioModelFor(radioId: string): string {
    if (radioId === 'cat-only') {
      return 'th-d74';
    }

    if (radioId === 'passive-only') {
      return 'monitor-only';
    }

    return 'tm-d710a';
  }

  function mountControl(radioId: string, tab = 'cat') {
    const { setRadioWorkspaceTab } = useRadioWorkspaceTab();
    setRadioWorkspaceTab(radioId, tab);
    const model = radioModelFor(radioId);

    const aprs = reactive(useAprsCardConnection(
      () => radioId,
      () => model,
      () => undefined,
    ));

    return mount(RadioCardSessionControl, {
      props: { radioId, radioModel: model },
      global: {
        provide: {
          [aprsCardConnectionKey]: aprs,
        },
        stubs: {
          ConnectionStatusBadge: defineComponent({
            props: ['status'],
            template: '<span data-test="badge">{{ status?.detail ?? status?.label }}</span>',
          }),
          HelpTooltip: true,
          UButton: buttonStub,
          UTooltip: { template: '<span><slot /></span>' },
          USwitch: switchStub,
          UDropdownMenu: defineComponent({
            name: 'UDropdownMenu',
            props: ['disabled', 'items'],
            template: '<div data-test="connect-menu" :data-disabled="String(disabled)"><slot /></div>',
          }),
          UModal: true,
          RadioPortDialog: defineComponent({
            props: ['open'],
            emits: ['confirm', 'update:open'],
            template:
              '<button v-if="open" data-test="port-confirm" @click="$emit(\'confirm\', \'/dev/ttyUSB0\')" />',
          }),
        },
      },
    });
  }

  it('should show Connect on session tabs and Connect · CAT on channels when only CAT is supported', () => {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'th-d74', manufacturer: 'Kenwood', name: 'TH-D74' },
          serialConfig: {},
          capabilities: { liveControl: true },
          cat: { protocol: 'kenwood' },
        },
      ]),
      menuCaptureActive: () => false,
      cancelTransfer: vi.fn(),
      progressOpen: ref(false),
      progressKind: ref(undefined),
      transferInFlight: ref(false),
    }));

    expect(mountControl('cat-only', 'channels').find('[data-test="action"]').attributes('data-label')).toBe('Connect · CAT');
  });

  it('should show Connect on session tabs and a mode menu on channels for multi-mode radios', () => {
    expect(mountControl('radio-a', 'aprs').find('[data-test="action"]').attributes('data-label')).toBe('Connect');
    expect(mountControl('radio-a', 'packet').find('[data-test="action"]').attributes('data-label')).toBe('Connect');
    expect(mountControl('radio-a', 'cat').find('[data-test="action"]').attributes('data-label')).toBe('Connect');

    const channels = mountControl('radio-a', 'channels');
    expect(channels.find('[data-test="action"]').attributes('data-label')).toBe('Connect');
    expect(channels.find('[data-test="connect-menu"]').attributes('data-disabled')).toBe('false');
  });

  it('should enable CAT Connect without APRS disable reasons on the CAT tab', () => {
    const wrapper = mountControl('radio-a', 'cat');
    const button = wrapper.find('[data-test="action"]');

    expect(button.attributes('data-disabled')).toBe('false');
    expect(button.attributes('data-loading')).toBe('false');
  });

  it('should toggle Monitor only from the passive checkbox', async () => {
    const wrapper = mountControl('radio-a', 'aprs');
    const toggle = wrapper.find('[data-test="monitor-only"]');

    expect(toggle.exists()).toBe(true);
    expect((toggle.element as HTMLInputElement).checked).toBe(true);

    await toggle.setValue(false);
    expect(setSelectedMode).toHaveBeenCalledWith('radio-a', 'host');
  });

  it('should start the host path when picking APRS from the connect menu', async () => {
    const wrapper = mountControl('radio-a', 'channels');
    const menu = wrapper.findComponent({ name: 'UDropdownMenu' });
    const menuItems = menu.props('items') as Array<Array<{ label: string; onSelect: () => void }>>;
    const aprsItem = menuItems[0].find((entry) => entry.label === 'APRS');

    aprsItem?.onSelect();
    await flushPromises();

    expect(hostConnect).toHaveBeenCalled();
    expect(monitorConnect).not.toHaveBeenCalled();
  });

  it('should not open host when picking APRS on a passive-only profile', async () => {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'monitor-only', manufacturer: 'Test', name: 'Monitor TNC' },
          serialConfig: {},
          capabilities: { liveControl: true, aprsReceive: true },
          cat: { protocol: 'kenwood' },
          aprs: { mode: 'monitor', baudRate: 9600, baudRates: [9600] },
        },
      ]),
      menuCaptureActive: () => false,
      cancelTransfer: vi.fn(),
      progressOpen: ref(false),
      progressKind: ref(undefined),
      transferInFlight: ref(false),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({
        id: 'passive-only',
        name: 'Monitor',
        model: 'monitor-only',
        serialPort: '/dev/ttyUSB0',
        aprsSerialPort: '/dev/ttyUSB1',
        baudRate: 19200,
      }),
      rememberSavedRadioPort: vi.fn(),
    }));

    const wrapper = mountControl('passive-only', 'channels');
    expect(wrapper.find('[data-test="connect-menu"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="action"]').attributes('data-label')).toBe('Connect · CAT');
  });

  it('should show Connect · CAT on Channels for passive-only APRS with CAT but no APRS menu item', () => {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'monitor-only', manufacturer: 'Test', name: 'Monitor TNC' },
          serialConfig: {},
          capabilities: { liveControl: true, aprsReceive: true },
          cat: { protocol: 'kenwood' },
          aprs: { mode: 'monitor', baudRate: 9600, baudRates: [9600] },
        },
      ]),
      menuCaptureActive: () => false,
      cancelTransfer: vi.fn(),
      progressOpen: ref(false),
      progressKind: ref(undefined),
      transferInFlight: ref(false),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({
        id: 'passive-only',
        name: 'Monitor',
        model: 'monitor-only',
        serialPort: '/dev/ttyUSB0',
        aprsSerialPort: '/dev/ttyUSB1',
        baudRate: 19200,
      }),
      rememberSavedRadioPort: vi.fn(),
    }));

    expect(mountControl('passive-only', 'channels').find('[data-test="action"]').attributes('data-label')).toBe(
      'Connect · CAT',
    );
  });

  it('should hide Connect on Channels when passive-only APRS has no CAT', () => {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'monitor-only', manufacturer: 'Test', name: 'Monitor TNC' },
          serialConfig: {},
          capabilities: { aprsReceive: true },
          aprs: { mode: 'monitor', baudRate: 9600, baudRates: [9600] },
        },
      ]),
      menuCaptureActive: () => false,
      cancelTransfer: vi.fn(),
      progressOpen: ref(false),
      progressKind: ref(undefined),
      transferInFlight: ref(false),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({
        id: 'passive-only',
        name: 'Monitor',
        model: 'monitor-only',
        aprsSerialPort: '/dev/ttyUSB1',
        baudRate: 19200,
      }),
      rememberSavedRadioPort: vi.fn(),
    }));

    expect(mountControl('passive-only', 'channels').find('[data-test="action"]').exists()).toBe(false);
  });

  it('should start passive monitor from Connect on the APRS tab for passive-only profiles', async () => {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'monitor-only', manufacturer: 'Test', name: 'Monitor TNC' },
          serialConfig: {},
          capabilities: { liveControl: true, aprsReceive: true },
          cat: { protocol: 'kenwood' },
          aprs: { mode: 'monitor', baudRate: 9600, baudRates: [9600] },
        },
      ]),
      menuCaptureActive: () => false,
      cancelTransfer: vi.fn(),
      progressOpen: ref(false),
      progressKind: ref(undefined),
      transferInFlight: ref(false),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({
        id: 'passive-only',
        name: 'Monitor',
        model: 'monitor-only',
        serialPort: '/dev/ttyUSB0',
        aprsSerialPort: '/dev/ttyUSB1',
        baudRate: 19200,
      }),
      rememberSavedRadioPort: vi.fn(),
    }));

    const wrapper = mountControl('passive-only', 'aprs');
    await wrapper.find('[data-test="action"]').trigger('click');
    await flushPromises();

    expect(monitorConnect).toHaveBeenCalled();
    expect(hostConnect).not.toHaveBeenCalled();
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

    const aprs = reactive(useAprsCardConnection(() => 'radio-a', () => 'tm-d710a', () => undefined));

    const wrapper = mount(RadioCardSessionControl, {
      props: { radioId: 'radio-a', radioModel: 'tm-d710a' },
      global: {
        provide: { [aprsCardConnectionKey]: aprs },
        components: { HelpTooltip },
        stubs: {
          ConnectionStatusBadge: defineComponent({
            props: ['status'],
            template: '<span data-test="badge">{{ status?.detail }}</span>',
          }),
          UButton: buttonStub,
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
