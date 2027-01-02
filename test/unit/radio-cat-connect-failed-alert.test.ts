// @vitest-environment happy-dom
import { computed, onBeforeUnmount, ref, shallowRef, toValue, type Ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stateStore = vi.hoisted(() => new Map<string, Ref<unknown>>());

vi.mock('../../app/composables/useSavedChannels', () => ({
  useSavedChannels: () => ({
    channels: ref([]),
    refresh: vi.fn(),
  }),
}));

vi.hoisted(() => {
  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
    }

    return stateStore.get(key)!;
  });
});

import RadioCat from '../../app/components/RadioCat.vue';
import { CAT_FAILED_CONNECT_CARD_ID_KEY } from '../../app/composables/useCardCatConnect';

describe('RadioCat connect failure alert', () => {
  beforeEach(() => {
    stateStore.clear();
    stateStore.set(CAT_FAILED_CONNECT_CARD_ID_KEY, ref('radio-1'));

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('toValue', toValue);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onBeforeUnmount', onBeforeUnmount);
    vi.stubGlobal('useTemplateRef', () => ref(null));
    vi.stubGlobal('useSlots', () => ({}));
    vi.stubGlobal('resolveComponent', () => 'span');
    vi.stubGlobal('useRoute', () => ({ query: {} }));
    vi.stubGlobal('useLandingReady', vi.fn());

    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          id: { model: 'tm-d710a', manufacturer: 'Kenwood', name: 'TM-D710A' },
          serialConfig: {},
          capabilities: { liveControl: true },
          cat: { protocol: 'kenwood' },
        },
      ]),
      openModulesInstall: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({ id: 'radio-1', name: 'Home', model: 'tm-d710a', serialPort: '/dev/ttyUSB0', baudRate: 19200 }),
      rememberSavedRadioPort: vi.fn(),
    }));
    vi.stubGlobal('useRadioBoard', () => ({ cardById: () => ({}), setCatPort: vi.fn() }));
    vi.stubGlobal('useOperatorLicense', () => ({
      choiceForRadio: () => ref(undefined),
      identityFor: () => undefined,
    }));
    vi.stubGlobal('useStationAntennas', () => ({
      antennas: ref([]),
      selected: ref(undefined),
      selectedStation: ref(undefined),
      stations: ref([]),
    }));
    vi.stubGlobal('useCat', () => ({
      liveRadios: ref([]),
      connecting: ref(false),
      error: ref('Port busy'),
      failedConnectReport: ref(undefined),
      connected: ref(false),
      lockedPorts: ref([]),
      failedConnectLog: ref([]),
      debugLogging: ref(false),
      connect: vi.fn(),
      disconnect: vi.fn(),
      setFrequency: vi.fn(),
      setMode: vi.fn(),
      setPower: vi.fn(),
      setTransmit: vi.fn(),
      setControlBand: vi.fn(),
      swapVfos: vi.fn(),
      setDebugLogging: vi.fn(),
      clearSerialLog: vi.fn(),
      saveSerialLog: vi.fn(),
      seedDevFixture: vi.fn(),
    }));
    vi.stubGlobal('useDeveloperPanels', () => ({ panels: ref({ catDebug: false }) }));
    vi.stubGlobal('useStationLog', () => ({ createQso: vi.fn() }));
    vi.stubGlobal('useScrolledShadow', () => ({ scrolled: ref(false), onScroll: vi.fn() }));
    vi.stubGlobal('onMounted', vi.fn());
    vi.stubGlobal('inject', () => null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should show a connect failed alert scoped to this saved radio card', () => {
    const wrapper = mount(RadioCat, {
      props: { savedRadioId: 'radio-1' },
      global: {
        stubs: {
          RadioTabToolbar: true,
          CatSessionPanel: true,
          CatDebugPanel: true,
          RadioPortDialog: true,
          CatQsoEditor: true,
          USelectMenu: true,
          USwitch: true,
          SerialTrafficList: true,
          RadioConnectionDialog: true,
          StationLogEditor: true,
          UButton: true,
          UIcon: true,
          UAlert: {
            props: ['title', 'description'],
            template:
              '<div data-test="connect-failed-alert">{{ title }}: <slot name="description" /><span v-if="description">{{ description }}</span></div>',
          },
          SerialConnectionDiagnosisBlock: true,
        },
      },
    });

    expect(wrapper.find('[data-test="connect-failed-alert"]').text()).toContain('Connect failed');
    expect(wrapper.find('[data-test="connect-failed-alert"]').text()).toContain('Port busy');
  });
});
