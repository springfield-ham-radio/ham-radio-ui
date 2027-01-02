// @vitest-environment happy-dom
import { computed, defineComponent, nextTick, reactive, ref, toValue, type Ref } from 'vue';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aprsCardConnectionKey } from '../../app/composables/aprs-card-connection-context';
import { useAprsCardConnection } from '../../app/composables/useAprsCardConnection';
import { catCardConnectionStatus } from '../../app/utils/radio-card-cat-status.ts';

const useStateStore = vi.hoisted(() => new Map<string, Ref<unknown>>());

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
}));

vi.hoisted(() => {
  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!useStateStore.has(key)) {
      useStateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
    }

    return useStateStore.get(key)!;
  });
});

import RadioCardSessionControl from '../../app/components/RadioCardSessionControl.vue';
import { MONITOR_ONLY_SWITCH_UI } from '../../app/utils/monitor-only-switch-ui';
import { useRadioWorkspaceTab } from '../../app/composables/useRadioWorkspaceTab';

const liveRadios = ref<Array<{ port: string }>>([]);
const connecting = ref(false);
const error = ref<string | null>(null);

const monitorConnect = vi.fn();
const hostConnect = vi.fn();
const requestedAprsModes = ref<Record<string, 'passive' | 'host'>>({ 'radio-a': 'passive' });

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

    requestedAprsModes.value = { 'radio-a': 'passive' };
    setSelectedMode = vi.fn((id: string, mode: 'passive' | 'host') => {
      requestedAprsModes.value = { ...requestedAprsModes.value, [id]: mode };
    });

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
      requestedModes: requestedAprsModes,
      setSelectedMode,
    }));
    vi.stubGlobal('useRoute', () => ({ query: {} }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const buttonStub = defineComponent({
    props: ['label', 'ariaLabel', 'disabled', 'loading', 'icon'],
    template:
      '<button data-test="action" :aria-label="ariaLabel" :data-icon="icon" :data-disabled="String(disabled)" :data-loading="String(loading)" :data-label="label || ariaLabel" @click="$emit(\'click\')">{{ label }}</button>',
  });

  const switchStub = defineComponent({
    name: 'USwitch',
    props: ['modelValue', 'disabled', 'label', 'ui', 'checkedIcon'],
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

  function mountControl(radioId: string, tab = 'cat', attachTo?: HTMLElement) {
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
      attachTo,
      global: {
        provide: {
          [aprsCardConnectionKey]: aprs,
        },
        stubs: {
          RadioSessionChip: defineComponent({
            props: ['chip'],
            template: '<span data-test="session-chip" :data-state="chip.state">{{ chip.label }}</span>',
          }),
          HelpTooltip: true,
          UButton: buttonStub,
          UTooltip: defineComponent({
            name: 'UTooltip',
            props: ['text', 'disabled'],
            template: '<span><slot /></span>',
          }),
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

  it('should show the RX only hint only while Monitor only is on', async () => {
    const wrapper = mountControl('radio-a', 'aprs');

    expect(wrapper.find('[data-test="monitor-rx-only-hint"]').exists()).toBe(true);

    await wrapper.find('[data-test="monitor-only"]').setValue(false);
    await nextTick();

    expect(wrapper.find('[data-test="monitor-rx-only-hint"]').exists()).toBe(false);
  });

  it('should explain receive-only mode on the Monitor only switch tooltip', () => {
    const wrapper = mountControl('radio-a', 'aprs');
    const tooltip = wrapper
      .findAllComponents({ name: 'UTooltip' })
      .find((entry) => entry.props('text') === 'Receive only · writes nothing to the radio');

    expect(tooltip).toBeTruthy();
  });

  it('should pass Monitor only switch ui that hides the check icon when unchecked', () => {
    const wrapper = mountControl('radio-a', 'aprs');
    const switchUi = wrapper.findComponent({ name: 'USwitch' }).props('ui') as typeof MONITOR_ONLY_SWITCH_UI;

    expect(switchUi).toEqual(MONITOR_ONLY_SWITCH_UI);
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

  function stubPassiveOnlyProfile(input: { withCat: boolean }): void {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'monitor-only', manufacturer: 'Test', name: 'Monitor TNC' },
          serialConfig: {},
          capabilities: input.withCat
            ? { liveControl: true, aprsReceive: true }
            : { aprsReceive: true },
          ...(input.withCat ? { cat: { protocol: 'kenwood' } } : {}),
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
        ...(input.withCat ? { serialPort: '/dev/ttyUSB0' } : {}),
        aprsSerialPort: '/dev/ttyUSB1',
        baudRate: 19200,
      }),
      rememberSavedRadioPort: vi.fn(),
    }));
  }

  it('should list CAT and Monitor only on Channels for passive-only APRS with CAT', () => {
    stubPassiveOnlyProfile({ withCat: true });
    const wrapper = mountControl('passive-only', 'channels');

    expect(wrapper.find('[data-test="connect-menu"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="action"]').attributes('data-label')).toBe('Connect');

    const menu = wrapper.findComponent({ name: 'UDropdownMenu' });
    const labels = (menu.props('items') as Array<Array<{ label: string }>>)[0].map((entry) => entry.label);
    expect(labels).toEqual(['CAT', 'Monitor only']);
  });

  it('should start passive monitor from a Monitor only menu pick without changing tabs', async () => {
    stubPassiveOnlyProfile({ withCat: true });
    const { radioWorkspaceTabFor } = useRadioWorkspaceTab();
    const wrapper = mountControl('passive-only', 'channels');
    const menu = wrapper.findComponent({ name: 'UDropdownMenu' });
    const monitorItem = (menu.props('items') as Array<Array<{ label: string; onSelect: () => void }>>)[0].find(
      (entry) => entry.label === 'Monitor only',
    );

    monitorItem?.onSelect();
    await flushPromises();

    expect(monitorConnect).toHaveBeenCalled();
    expect(hostConnect).not.toHaveBeenCalled();
    expect(radioWorkspaceTabFor('passive-only')).toBe('channels');
  });

  it('should show Connect · Monitor only on Channels for passive-only APRS without CAT', () => {
    stubPassiveOnlyProfile({ withCat: false });
    const wrapper = mountControl('passive-only', 'channels');

    expect(wrapper.find('[data-test="connect-menu"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="action"]').attributes('data-label')).toBe('Connect · Monitor only');
  });

  it('should list CAT, APRS, Packet and Monitor only for a host-capable APRS radio', () => {
    const wrapper = mountControl('radio-a', 'channels');
    const menu = wrapper.findComponent({ name: 'UDropdownMenu' });
    const labels = (menu.props('items') as Array<Array<{ label: string }>>)[0].map((entry) => entry.label);
    expect(labels).toEqual(['CAT', 'APRS', 'Packet', 'Monitor only']);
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

  it.each(['channels', 'cat', 'aprs', 'packet'])(
    'should keep a labeled primary Connect visible in a focused split pane header on the %s tab while offline',
    (tab) => {
      const style = document.createElement('style');
      style.textContent = readFileSync(resolve(__dirname, '../../app/assets/css/v4-shell.css'), 'utf8');
      document.head.append(style);
      const shell = document.createElement('div');
      shell.className = 'v4-shell';
      const header = document.createElement('header');
      header.className = 'v4-pane-header v4-pane-header-focused v4-pane-header-workspace';
      shell.append(header);
      document.body.append(shell);
      const headerControlFill = getComputedStyle(header).getPropertyValue('--header-control-bg').trim();

      try {
        const wrapper = mountControl('radio-a', tab, header);
        const button = wrapper.find('[data-test="action"]');

        expect(wrapper.find('[data-test="session-chip"][data-state="live"]').exists()).toBe(false);
        expect(button.exists()).toBe(true);
        expect(button.text()).toBe('Connect');
        expect(button.attributes('aria-label')).toMatch(/^Connect/);
        expect(button.attributes('data-icon')).toBe('i-lucide-plug');
        expect(headerControlFill).not.toBe('');
        expect(getComputedStyle(button.element).backgroundColor).not.toBe(headerControlFill);
        wrapper.unmount();
      } finally {
        shell.remove();
        style.remove();
      }
    },
  );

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
    expect(mountControl('radio-a', 'cat').find('[data-test="session-chip"]').text()).toContain('CAT');

    setRadioWorkspaceTab('radio-b', 'cat');
    expect(mountControl('radio-b', 'cat').find('[data-test="session-chip"][data-state="live"]').exists()).toBe(false);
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
    expect(wrapper.find('[data-test="session-chip"]').text()).toContain('CAT');
  });

  describe('Monitor only switch beside Connect', () => {
    const thD74Aprs = {
      mode: 'monitor',
      baudRate: 9600,
      baudRates: [9600],
      dtr: 'asserted',
      rts: 'asserted',
      host: {
        entry: 'manual',
        kissExit: [0xc0, 0xff, 0xc0],
        enter: [],
        flowControl: 'none',
        dtr: 'asserted',
        rts: 'asserted',
        setup: ['Press [F], then [LIST] until the display shows KISS ON.'],
        recovery: ['Disconnect sends the KISS exit once and releases the port.'],
      },
    };

    function stubThD74(): void {
      vi.stubGlobal('useRadio', () => ({
        configurations: ref([
          {
            id: { model: 'th-d74', manufacturer: 'Kenwood', name: 'TH-D74' },
            serialConfig: {},
            capabilities: { liveControl: true, aprsReceive: true },
            cat: { protocol: 'kenwood' },
            aprs: thD74Aprs,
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
          id: 'cat-only',
          name: 'HT',
          model: 'th-d74',
          serialPort: '/dev/ttyACM0',
          baudRate: 9600,
        }),
        rememberSavedRadioPort: vi.fn(),
      }));
    }

    function stubHostLive(radioId: string): void {
      vi.stubGlobal('useAprsHost', () => ({
        snapshots: ref({ [radioId]: { connected: true, path: '/dev/ttyUSB1', kissConfirmed: true } }),
        connecting: ref({}),
        cardPorts: ref({}),
        watchCard: vi.fn(),
        connect: hostConnect,
        disconnect: vi.fn(),
      }));
    }

    it.each(['aprs', 'packet'])(
      'TM-D710A: offers Monitor only on the %s tab while CAT is live on the PC port and APRS is offline',
      async (tab) => {
        catPorts.value = { 'radio-a': '/dev/ttyUSB0' };
        liveRadios.value = [{ port: '/dev/ttyUSB0' } as never];

        const wrapper = mountControl('radio-a', tab);
        const toggle = wrapper.find('[data-test="monitor-only"]');

        expect(wrapper.find('[data-test="action"]').attributes('data-label')).toBe('Connect');
        expect(toggle.exists()).toBe(true);

        await toggle.setValue(false);
        expect(setSelectedMode).toHaveBeenCalledWith('radio-a', 'host');
      },
    );

    it('TM-D710A: Connect opens the passive monitor, not KISS, with CAT live and Monitor only on', async () => {
      catPorts.value = { 'radio-a': '/dev/ttyUSB0' };
      liveRadios.value = [{ port: '/dev/ttyUSB0' } as never];

      const wrapper = mountControl('radio-a', 'aprs');
      expect(wrapper.find('[data-test="monitor-only"]').exists()).toBe(true);

      await wrapper.find('[data-test="action"]').trigger('click');
      await flushPromises();

      expect(monitorConnect).toHaveBeenCalled();
      expect(hostConnect).not.toHaveBeenCalled();
    });

    it('TM-D710A: hides the switch while the APRS session is open', () => {
      stubHostLive('radio-a');

      const wrapper = mountControl('radio-a', 'aprs');

      expect(wrapper.find('[data-test="monitor-only"]').exists()).toBe(false);
      expect(wrapper.find('[data-test="action"]').attributes('data-label')).toBe('Disconnect');
    });

    it('TH-D74: offers Monitor only on the APRS tab while disconnected', () => {
      stubThD74();

      const wrapper = mountControl('cat-only', 'aprs');

      expect(wrapper.find('[data-test="action"]').attributes('data-label')).toBe('Connect');
      expect(wrapper.find('[data-test="monitor-only"]').exists()).toBe(true);
    });

    it('TH-D74: hides the switch while CAT holds the shared USB port', () => {
      stubThD74();
      catPorts.value = { 'cat-only': '/dev/ttyACM0' };
      liveRadios.value = [{ port: '/dev/ttyACM0' } as never];

      const wrapper = mountControl('cat-only', 'aprs');

      expect(wrapper.find('[data-test="monitor-only"]').exists()).toBe(false);
    });
  });

  it('should render one Disconnect action and no help icon or Connected pseudo-button while live', () => {
    catPorts.value = { 'radio-a': '/dev/ttyUSB0' };
    liveRadios.value = [{ port: '/dev/ttyUSB0' } as never];

    const wrapper = mountControl('radio-a', 'cat');
    const actions = wrapper.findAll('[data-test="action"]');

    expect(actions.map((action) => action.attributes('data-label'))).toEqual(['Disconnect']);
    expect(wrapper.find('help-tooltip-stub').exists()).toBe(false);
    expect(wrapper.html()).not.toContain('Connected');
    expect(wrapper.find('[data-test="session-chip"][data-state="live"]').text()).toBe('✓ CAT');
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
