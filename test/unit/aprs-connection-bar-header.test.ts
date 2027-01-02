// @vitest-environment happy-dom
import { computed, defineComponent, inject, reactive, ref, toValue } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aprsCardConnectionKey } from '../../app/composables/aprs-card-connection-context';
import { useAprsCardConnection } from '../../app/composables/useAprsCardConnection';
import AprsConnectionBar from '../../app/components/AprsConnectionBar.vue';

const kissPillStub = defineComponent({
  name: 'RadioKissStatusPill',
  setup() {
    const aprs = inject(aprsCardConnectionKey) as ReturnType<typeof useAprsCardConnection> | undefined;

    return { aprs };
  },
  template: `
    <div>
      <a v-if="!aprs?.kissListening" data-test="prefs-link" href="/preferences">Edit in Preferences</a>
      <button v-if="aprs?.showRetryDetection" data-test="retry">Retry detection</button>
    </div>
  `,
});

describe('AprsConnectionBar radio tab toolbar', () => {
  const d710Config = {
    id: { model: 'tm-d710a', manufacturer: 'Kenwood', name: 'TM-D710A' },
    serialConfig: {},
    capabilities: { liveControl: true },
    cat: { protocol: 'kenwood' },
    aprs: { passive: {}, host: { link: { entry: 'manual' } } },
  };

  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onUnmounted', vi.fn());
    vi.stubGlobal('toValue', toValue);
    vi.stubGlobal('useRoute', () => ({ query: {} }));

    vi.stubGlobal('useAprs', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      lockedPorts: ref({}),
      watchCard: vi.fn(),
      disconnect: vi.fn(),
      connect: vi.fn(),
      unavailable: vi.fn(),
    }));
    vi.stubGlobal('useAprsHost', () => ({
      snapshots: ref({ 'card-1': { connected: true, detectPhase: 'waiting-traffic' } }),
      connecting: ref({}),
      cardPorts: ref({}),
      watchCard: vi.fn(),
      disconnect: vi.fn(),
      connect: vi.fn(),
      retryDetection: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({
        id: 'card-1',
        name: 'Radio',
        model: 'tm-d710a',
        serialPort: '/dev/ttyUSB0',
        aprsSerialPort: '/dev/ttyUSB1',
      }),
    }));
    vi.stubGlobal('useRadio', () => ({ configurations: ref([d710Config]) }));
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

  function mountBar(overrides?: Partial<{ hostConnected: boolean }>) {
    const hostSnapshots = ref(
      overrides?.hostConnected === false
        ? {}
        : { 'card-1': { connected: true, detectPhase: 'waiting-traffic' } },
    );

    vi.stubGlobal('useAprsHost', () => ({
      snapshots: hostSnapshots,
      connecting: ref({}),
      cardPorts: ref({}),
      watchCard: vi.fn(),
      disconnect: vi.fn(),
      connect: vi.fn(),
      retryDetection: vi.fn(),
    }));

    const aprs = reactive(useAprsCardConnection(() => 'card-1', () => 'tm-d710a', () => 'Radio'));

    return mount(AprsConnectionBar, {
      props: {
        tab: 'stations',
        tabs: [{ label: 'Stations', value: 'stations' }],
      },
      global: {
        provide: { [aprsCardConnectionKey]: aprs },
        stubs: {
          RadioTabToolbar: defineComponent({
            name: 'RadioTabToolbar',
            props: ['tabs', 'tab', 'status', 'help', 'scrolled'],
            template: '<div data-test="radio-tab-toolbar"><slot name="after-tabs" /></div>',
          }),
          RadioKissStatusPill: kissPillStub,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
          NuxtLink: defineComponent({
            template: '<a data-test="prefs-link"><slot /></a>',
          }),
        },
      },
    });
  }

  it('forwards tabs and v-model:tab to RadioTabToolbar', () => {
    const tabs = [
      { label: 'Monitor', value: 'monitor' },
      { label: 'Terminal', value: 'terminal' },
    ];

    const aprs = reactive(useAprsCardConnection(() => 'card-1', () => 'tm-d710a', () => 'Radio'));

    const wrapper = mount(AprsConnectionBar, {
      props: {
        tabs,
        tab: 'monitor',
      },
      global: {
        provide: { [aprsCardConnectionKey]: aprs },
        stubs: {
          RadioTabToolbar: {
            name: 'RadioTabToolbar',
            props: ['tabs', 'tab', 'status', 'help', 'scrolled'],
            template: '<div data-test="radio-tab-toolbar" />',
          },
          RadioKissStatusPill: kissPillStub,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
          NuxtLink: true,
        },
      },
    });

    const headerVm = wrapper.findComponent({ name: 'RadioTabToolbar' });
    expect(headerVm.props('tabs')).toEqual(tabs);
    expect(headerVm.props('tab')).toBe('monitor');
    expect(typeof headerVm.props('help')).toBe('string');
  });

  it('passes a string help tooltip and hides Retry detection while disconnected', () => {
    const wrapper = mountBar({ hostConnected: false });
    const toolbar = wrapper.findComponent({ name: 'RadioTabToolbar' });

    expect(typeof toolbar.props('help')).toBe('string');
    expect(wrapper.find('[data-test="prefs-link"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="retry"]').exists()).toBe(false);
  });

  it('shows Retry detection only while a host session is open', () => {
    const wrapper = mountBar({ hostConnected: true });
    expect(wrapper.find('[data-test="retry"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="prefs-link"]').exists()).toBe(false);
  });

  it('includes the Packet host notice in toolbar help when hostNotice is set', () => {
    const aprs = reactive(useAprsCardConnection(() => 'card-1', () => 'tm-d710a', () => 'Radio'));
    const hostNotice = 'Packet needs Host mode. Monitor only does not open a KISS session.';

    const wrapper = mount(AprsConnectionBar, {
      props: {
        tab: 'monitor',
        tabs: [{ label: 'Monitor', value: 'monitor' }],
        hostNotice,
      },
      global: {
        provide: { [aprsCardConnectionKey]: aprs },
        stubs: {
          RadioTabToolbar: {
            name: 'RadioTabToolbar',
            props: ['tabs', 'tab', 'status', 'help', 'scrolled'],
            template: '<div data-test="radio-tab-toolbar" />',
          },
          RadioKissStatusPill: kissPillStub,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
          NuxtLink: true,
        },
      },
    });

    const toolbar = wrapper.findComponent({ name: 'RadioTabToolbar' });
    expect(String(toolbar.props('help'))).toContain('Packet needs Host mode');
  });
});