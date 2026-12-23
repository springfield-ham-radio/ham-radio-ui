// @vitest-environment happy-dom
import { computed, defineComponent, nextTick, ref, useTemplateRef } from 'vue';
import { defaultStationAntennaStore } from '../../app/utils/antenna-station.ts';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const headerWidth = ref(280);

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({
    width: headerWidth,
    height: ref(0),
  }),
}));

import RadioCard from '../../app/components/RadioCard.vue';
import { CONNECTION_BADGE_COMPACT_BELOW_PX } from '../../app/utils/connection-status.ts';

describe('Radio card header compact badge', () => {
  beforeEach(() => {
    headerWidth.value = 280;
    vi.stubGlobal('useRadioBoard', () => ({
      moveCardInSidebarOrder: vi.fn(),
    }));
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('provide', () => {});
    vi.stubGlobal('useState', (key: string, init?: () => unknown) =>
      ref(typeof init === 'function' ? init() : undefined),
    );
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      memoryUnsaved: ref(false),
      menuCaptureActive: () => false,
      cardMemoryUnsavedCount: () => 0,
    }));
    vi.stubGlobal('useStationAntennas', () => ({
      stations: ref([]),
      store: ref(defaultStationAntennaStore()),
    }));
    vi.stubGlobal('useMenuCapture', () => ({
      session: ref(undefined),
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

  function mountCard(options: { embedded?: boolean } = {}) {
    return mount(RadioCard, {
      props: {
        radio: {
          id: 'radio-1',
          name: 'Home',
          manufacturer: 'Kenwood',
          model: 'tm-d710a',
          serialPort: '/dev/ttyUSB0',
          baudRate: 19200,
          createdAt: 0,
          updatedAt: 0,
        },
        focused: false,
        fill: false,
        embedded: options.embedded,
        workspacePane: options.embedded,
      },
      global: {
        stubs: {
          RadioWorkspace: true,
          RadioProgressDialog: true,
          MenuCaptureStopSessionDialog: true,
          DriverTrustBadges: true,
          RadioCardSessionControl: defineComponent({
            props: ['compactBadge'],
            template: '<span data-test="compact-badge">{{ compactBadge }}</span>',
          }),
          UButton: true,
          UIcon: true,
          UAlert: true,
        },
      },
    });
  }

  it('should pass compactBadge below 352px and full width above', async () => {
    expect(CONNECTION_BADGE_COMPACT_BELOW_PX).toBe(352);

    const narrow = mountCard();
    await nextTick();
    expect(narrow.find('[data-test="compact-badge"]').text()).toBe('true');

    headerWidth.value = 400;
    const wide = mountCard();
    await nextTick();
    expect(wide.find('[data-test="compact-badge"]').text()).toBe('false');
  });

  it('should show the card name over the model in the embedded name row without a Live pill', async () => {
    const wrapper = mountCard({ embedded: true });
    await nextTick();

    expect(wrapper.find('[data-test="card-name"]').text()).toBe('Home');
    expect(wrapper.find('[data-test="card-model"]').text()).toBe('Kenwood TM-D710A');
    expect(wrapper.find('.v4-status-live').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Live');
  });
});
