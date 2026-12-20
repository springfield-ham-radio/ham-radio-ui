// @vitest-environment happy-dom
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultStationAntennaStore } from '../../app/utils/antenna-station.ts';
import type { MenuCaptureSessionState } from '../../app/utils/menu-capture';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(800), height: ref(0) }),
}));

import RadioCard from '../../app/components/RadioCard.vue';
import { defineComponent } from 'vue';

const sessionState = ref<Record<string, MenuCaptureSessionState | undefined>>({});
const useStateMap = new Map<string, ReturnType<typeof ref>>();

describe('RadioCard menu capture stop dialog mount', () => {
  beforeEach(() => {
    useStateMap.clear();
    sessionState.value = {
      'radio-1': {
        sessionId: 'session-exported',
        savedRadioId: 'radio-1',
        createdAt: '2026-12-05T00:00:00.000Z',
        updatedAt: '2026-12-05T00:00:00.000Z',
        baselineByteLength: 16,
        steps: [],
        export: { savedAt: '2026-12-05T00:00:00.000Z', path: '/downloads/capture.hmenucap' },
      },
    };

    vi.stubGlobal('useRadioBoard', () => ({
      moveCardInSidebarOrder: vi.fn(),
    }));
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('provide', () => {});
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (!useStateMap.has(key)) {
        useStateMap.set(
          key,
          key === 'menu-capture-sessions-by-saved-radio'
            ? sessionState
            : ref(typeof init === 'function' ? init() : undefined),
        );
      }

      return useStateMap.get(key)!;
    });
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      memoryUnsaved: ref(false),
      menuCaptureActive: () => false,
    }));
    vi.stubGlobal('useStationAntennas', () => ({
      stations: ref([]),
      store: ref(defaultStationAntennaStore()),
    }));
    vi.stubGlobal('useMenuCaptureStopSessionState', () => ({
      dialogOpen: ref(false),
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
    vi.stubGlobal('onUnmounted', vi.fn());
    vi.stubGlobal('useSavedRadios', () => ({ radioById: () => undefined }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should mount MenuCaptureStopSessionDialog when only a shared session remains after export', async () => {
    const wrapper = mount(RadioCard, {
      props: {
        radio: {
          id: 'radio-1',
          name: 'Home',
          model: 'tm-d710a',
          serialPort: '/dev/ttyUSB0',
          baudRate: 19200,
          createdAt: 0,
          updatedAt: 0,
        },
        focused: false,
        fill: false,
      },
      global: {
        stubs: {
          RadioWorkspace: true,
          RadioProgressDialog: true,
          RadioCardSessionControl: true,
          DriverTrustBadges: true,
          MenuCaptureStopSessionDialog: defineComponent({
            template: '<div data-test="stop-session-dialog" />',
          }),
          UButton: true,
          UIcon: true,
          UAlert: true,
        },
      },
    });

    await nextTick();
    expect(wrapper.find('[data-test="stop-session-dialog"]').exists()).toBe(true);
  });
});
