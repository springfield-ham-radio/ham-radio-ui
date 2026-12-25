// @vitest-environment happy-dom
import { computed, defineComponent, nextTick, onMounted, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { useRadio } from '../../app/composables/useRadio.ts';
import {
  applyOptionalCardSerialPrefill,
  resolveActiveRadioConfiguration,
} from '../../app/utils/sniffer-card-serial-prefill.ts';
import { SNIFFER_CAPTURE_SERIAL_KEY } from '../../app/utils/sniffer-local-capture.ts';

const startWatching = vi.fn();
const releasePageWatch = vi.fn();
const refreshPorts = vi.fn(async () => undefined);

const stateStore = new Map<string, ReturnType<typeof ref>>();
const transferCardId = ref<string | undefined>('card-1');
const focusedCardId = ref<string | undefined>('card-1');

const radioId = {
  manufacturer: 'Icom',
  model: 'ic-d74',
  name: 'IC-D74',
};

describe('sniffer card serial prefill', () => {
  beforeEach(() => {
    stateStore.clear();
    localStorage.clear();
    startWatching.mockClear();
    releasePageWatch.mockClear();
    refreshPorts.mockClear();

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (!stateStore.has(key)) {
        stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
      }

      return stateStore.get(key)!;
    });
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
    vi.stubGlobal('getCurrentInstance', () => null);
    vi.stubGlobal('useCatPortLock', () => ({
      lockedPorts: ref([]),
      holderFor: () => undefined,
      setHolderPorts: vi.fn(),
    }));
    vi.stubGlobal('useRadioBoard', () => ({
      transferCardId,
      focusedCardId,
      cards: ref([{ id: 'card-1', name: 'D74' }]),
      openGuestCard: vi.fn(),
      focusCard: vi.fn(),
      beginTransfer: vi.fn(),
      clearTransfer: vi.fn(),
      setArrangement: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
    vi.stubGlobal('useUnsavedMemoryConfirm', () => ({
      confirmReplaceUnsaved: vi.fn(async () => true),
      confirmCloseDiscard: vi.fn(async () => true),
      confirmQuitUnsaved: vi.fn(async () => true),
      pending: ref(undefined),
      cancel: vi.fn(),
      discard: vi.fn(),
    }));
    vi.stubGlobal('useSnifferCapture', () => ({
      markCaptureActive: vi.fn(),
      syncCapturingFromBridgeStatus: vi.fn(),
      clearCaptureSession: vi.fn(),
    }));
    vi.stubGlobal('useSnifferLocalCaptureState', () => ({
      vendorPort: ref(undefined),
      capturing: ref(false),
    }));
    vi.stubGlobal('useSnifferCaptureSession', () => ({
      appPortPath: ref(undefined),
      snifferComputerPath: ref(undefined),
      lastCaptureLogFile: ref(undefined),
      lastSnifferProcessLog: ref(undefined),
    }));
    vi.stubGlobal('useSniffer', () => ({
      reachable: ref(false),
      snifferVersion: ref(undefined),
      status: ref({ running: false, packetCount: 0 }),
      ports: ref([]),
      portsPending: ref(false),
      packets: ref([]),
      errorMessage: ref(''),
      starting: ref(false),
      stopping: ref(false),
      saving: ref(false),
      refreshPorts,
      start: vi.fn(),
      stop: vi.fn(),
      clearPackets: vi.fn(),
      saveCapture: vi.fn(),
      startWatching,
      releasePageWatch,
      connect: vi.fn(),
    }));
    vi.stubGlobal('navigator', { userAgent: 'vitest', clipboard: { writeText: vi.fn() } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('exposes getRadioConfiguration on the real useRadio() return object', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();

    type RadioApi = ReturnType<typeof useRadio>;
    const _apiShape: keyof RadioApi = 'getRadioConfiguration';
    expect(_apiShape).toBe('getRadioConfiguration');
    expect(typeof radio.getRadioConfiguration).toBe('function');

    stateStore.get('radio-configurations')!.value = [
      {
        id: radioId,
        version: '1.0.0',
        description: 'D74',
        settingsSchema: {},
        memoryConfig: { chunkSize: 8, addressSize: 1, addressEndianness: 'big', segments: {} },
        serialConfig: { baudRate: 19_200, rts: true, dtr: false },
        readMemory: [],
        writeMemory: [],
      },
    ];
    stateStore.get('radio-card-sessions')!.value = {
      'card-1': {
        activeRadioId: radioId,
      },
    };

    const config = radio.getRadioConfiguration(radioId);
    expect(config?.serialConfig.baudRate).toBe(19_200);
    expect(resolveActiveRadioConfiguration(radio.activeRadioId.value, radio.getRadioConfiguration)?.serialConfig.baudRate).toBe(
      19_200,
    );
  });

  it('resolveActiveRadioConfiguration never throws when lookup is missing', () => {
    expect(resolveActiveRadioConfiguration(radioId, undefined)).toBeUndefined();
    expect(
      resolveActiveRadioConfiguration(radioId, () => {
        throw new Error('catalog unavailable');
      }),
    ).toBeUndefined();
  });

  it('mount harness runs startWatching when an active radio id is set', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    useRadio();

    stateStore.get('radio-configurations')!.value = [
      {
        id: radioId,
        version: '1.0.0',
        description: 'D74',
        settingsSchema: {},
        memoryConfig: { chunkSize: 8, addressSize: 1, addressEndianness: 'big', segments: {} },
        serialConfig: { baudRate: 9600, rts: false, dtr: true },
        readMemory: [],
        writeMemory: [],
      },
    ];
    stateStore.get('radio-card-sessions')!.value = {
      'card-1': { activeRadioId: radioId },
    };

    const applied = ref<{ baudRate?: number }>({});

    const SnifferMountHarness = defineComponent({
      name: 'SnifferMountHarness',
      setup() {
        const { activeRadioId, getRadioConfiguration } = useRadio();
        const radioConfig = computed(() =>
          resolveActiveRadioConfiguration(activeRadioId.value, getRadioConfiguration),
        );
        const status = ref({ running: false, packetCount: 0 });

        const runOptionalPrefill = () => {
          applyOptionalCardSerialPrefill({
            config: radioConfig.value,
            captureRunning: status.value.running,
            hasPersistedCaptureSerialPrefs: Boolean(localStorage.getItem(SNIFFER_CAPTURE_SERIAL_KEY)),
            apply: (hint) => {
              applied.value = hint;
            },
          });
        };

        onMounted(() => {
          try {
            runOptionalPrefill();
          } catch {
            // same guard as RadioSniffer
          }

          startWatching();
        });

        return () => null;
      },
    });

    let wrapper!: ReturnType<typeof mount>;
    expect(() => {
      wrapper = mount(SnifferMountHarness, { attachTo: document.body });
    }).not.toThrow();
    await nextTick();
    await flushPromises();

    expect(startWatching).toHaveBeenCalledTimes(1);
    expect(applied.value.baudRate).toBe(9600);

    wrapper.unmount();
  });
});
