// @vitest-environment happy-dom
import { computed, defineComponent, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(800), height: ref(0) }),
}));

import RadioCard from '../../app/components/RadioCard.vue';
import type { SavedRadio } from '../../app/utils/saved-radios.ts';

const baseRadio: SavedRadio = {
  id: 'radio-1',
  name: 'Home',
  manufacturer: 'Kenwood',
  model: 'tm-d710a',
  serialPort: '/dev/ttyUSB0',
  createdAt: 0,
  updatedAt: 0,
};

const stubs = {
  RadioWorkspace: defineComponent({ template: '<div />' }),
  RadioProgressDialog: defineComponent({ template: '<div />' }),
  MenuCaptureStopSessionDialog: defineComponent({ template: '<div />' }),
  RadioCardSessionControl: defineComponent({ template: '<div data-test="session-control" />' }),
  DriverTrustBadges: defineComponent({ template: '<div />' }),
  UIcon: defineComponent({ template: '<span />' }),
  UAlert: defineComponent({ template: '<div />' }),
  UDropdownMenu: defineComponent({ template: '<div><slot /></div>' }),
  UButton: defineComponent({
    props: ['icon', 'ariaLabel'],
    emits: ['click'],
    template: '<button type="button" :aria-label="ariaLabel" :data-icon="icon" @click="$emit(\'click\')" />',
  }),
};

function mountPopoutCard() {
  return mount(RadioCard, {
    props: {
      radio: baseRadio,
      focused: true,
      fill: true,
      embedded: true,
      isPopout: true,
    },
    global: { stubs },
    attachTo: document.body,
  });
}

describe('RadioCard pop-out window', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => ref(typeof init === 'function' ? init() : undefined));
    vi.stubGlobal('provide', () => {});
    vi.stubGlobal('useTemplateRef', () => ref(null));
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useRadioBoard', () => ({
      moveCardInSidebarOrder: vi.fn(),
    }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      memoryUnsaved: ref(false),
      menuCaptureActive: () => false,
      cardMemoryUnsavedCount: () => 0,
    }));
    vi.stubGlobal('useMenuCaptureSessionVisible', () => ref(false));
    vi.stubGlobal('useMenuCaptureStopSessionState', () => ({ dialogOpen: ref(false) }));
    vi.stubGlobal('useStationAntennas', () => ({
      stations: ref([]),
      store: ref({ antennas: {}, savedRadioAntennas: {} }),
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
    vi.stubGlobal('useSavedRadios', () => ({ radioById: () => undefined }));
    vi.stubGlobal('onUnmounted', vi.fn());
    vi.stubGlobal('useRoute', () => ({ query: {} }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows Connect/Read/Write session controls when embedded in a pop-out', () => {
    const wrapper = mountPopoutCard();
    expect(wrapper.find('[data-test="session-control"]').exists()).toBe(true);
  });

  it('hides the close button in a pop-out window', () => {
    const wrapper = mountPopoutCard();
    const close = wrapper.find('button[aria-label="Close radio"]');
    expect(close.exists()).toBe(false);
  });
});
