// @vitest-environment happy-dom
import { computed, defineComponent, reactive, ref, toValue } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aprsCardConnectionKey } from '../../app/composables/aprs-card-connection-context';
import { useAprsCardConnection } from '../../app/composables/useAprsCardConnection';
import AprsConnectionBar from '../../app/components/AprsConnectionBar.vue';
import RadioAprsConnectMode from '../../app/components/RadioAprsConnectMode.vue';
import RadioOfflineConnect from '../../app/components/RadioOfflineConnect.vue';
import { aprsKissStatusPill } from '../../app/utils/aprs-connection';

const d710Config = {
  id: { model: 'tm-d710a', manufacturer: 'Kenwood', name: 'TM-D710A' },
  serialConfig: {},
  capabilities: { liveControl: true, aprsReceive: true },
  cat: { protocol: 'kenwood' },
  aprs: {
    baudRate: 9600,
    baudRates: [9600],
    passive: {},
    host: { link: { entry: 'manual' }, flowControl: 'software' },
  },
};

const thD74Config = {
  id: { model: 'kenwood-th-d74', manufacturer: 'Kenwood', name: 'TH-D74' },
  serialConfig: {},
  capabilities: { liveControl: true, aprsReceive: true },
  cat: { protocol: 'kenwood' },
  aprs: {
    mode: 'kiss',
    baudRate: 9600,
    baudRates: [9600],
    host: {
      entry: 'manual',
      kissExit: [0xc0, 0xff, 0xc0],
      enter: [],
      flowControl: 'none',
      setup: ['Turn KISS on at the radio before Connect.'],
      recovery: ['Disconnect sends the KISS exit.'],
    },
  },
};

describe('APRS tab connect mode choice (v4 tab chrome)', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onUnmounted', vi.fn());
    vi.stubGlobal('toValue', toValue);
    vi.stubGlobal('useRoute', () => ({ query: {} }));
    vi.stubGlobal('useState', () => ref({}));
    vi.stubGlobal('useAprs', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      lockedPorts: ref([]),
      watchCard: vi.fn(),
      disconnect: vi.fn(),
      connect: vi.fn(),
    }));
    vi.stubGlobal('useAprsHost', () => ({
      snapshots: ref({}),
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
        name: 'Mobile',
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
  });

  afterEach(() => {
    vi.unstubAllGlobals();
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
      '<input type="checkbox" data-test="aprs-connect-mode" :checked="modelValue" :disabled="disabled" @change="onInput" />',
  });

  function mountAprsBar(model: () => string, config = d710Config) {
    vi.stubGlobal('useRadio', () => ({ configurations: ref([config]) }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({
        id: 'card-1',
        name: 'Mobile',
        model: model(),
        serialPort: '/dev/ttyUSB0',
        aprsSerialPort: '/dev/ttyUSB1',
      }),
    }));

    const aprs = reactive(useAprsCardConnection(() => 'card-1', model, () => 'Mobile'));

    const wrapper = mount(AprsConnectionBar, {
      props: {
        tab: 'stations',
        tabs: [{ label: 'Stations', value: 'stations' }],
      },
      global: {
        provide: { [aprsCardConnectionKey]: aprs },
        components: { RadioAprsConnectMode },
        stubs: {
          RadioTabToolbar: defineComponent({
            name: 'RadioTabToolbar',
            template: '<div><slot name="after-tabs" /><slot name="identity" /></div>',
          }),
          RadioKissStatusPill: true,
          USwitch: switchStub,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
    });

    return { wrapper, aprs };
  }

  it('shows Monitor only / KISS choice on the APRS tab toolbar before connect for TM-D710A', () => {
    const { wrapper } = mountAprsBar(() => 'tm-d710a');
    const mode = wrapper.find('[data-test="aprs-connect-mode"]');

    expect(mode.exists()).toBe(true);
    expect(mode.element).toBeInstanceOf(HTMLInputElement);
  });

  it('does not offer Monitor only on kiss-only TH-D74 before connect', () => {
    const { wrapper } = mountAprsBar(() => 'kenwood-th-d74', thD74Config);
    expect(wrapper.find('[data-test="aprs-connect-mode"]').exists()).toBe(false);
  });

  it('connects passive when Monitor only is selected from the offline banner', async () => {
    const aprs = reactive(useAprsCardConnection(() => 'card-1', () => 'tm-d710a', () => 'Mobile'));
    vi.stubGlobal('useAprsTncMode', () => ({
      requestedModes: ref({ 'card-1': 'passive' }),
      setSelectedMode: vi.fn(),
    }));

    const connectAprs = vi.spyOn(aprs, 'connectAprs');

    const wrapper = mount(RadioOfflineConnect, {
      props: {
        radioName: 'Mobile',
        portLabel: '/dev/ttyUSB1',
        compact: true,
        onConnect: () => {
          void aprs.connectAprs();
        },
      },
      global: {
        provide: { [aprsCardConnectionKey]: aprs },
        components: { RadioAprsConnectMode },
        stubs: {
          RadioStatusPill: true,
          USwitch: switchStub,
          UButton: defineComponent({
            template: '<button data-test="offline-connect" @click="$emit(\'connect\')">Connect</button>',
          }),
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
      slots: {
        'before-connect': RadioAprsConnectMode,
      },
    });

    expect(wrapper.find('[data-test="aprs-connect-mode"]').exists()).toBe(true);

    await wrapper.find('[data-test="offline-connect"]').trigger('click');
    expect(connectAprs).toHaveBeenCalled();
  });

  it('shows a Monitor pill when a passive session is open', () => {
    expect(
      aprsKissStatusPill({
        open: true,
        connecting: false,
        kissConfirmed: false,
        passiveMonitor: true,
      }).label,
    ).toBe('Monitor');
  });
});