// @vitest-environment happy-dom
import { computed, defineComponent, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(800), height: ref(0) }),
}));
import RadioCard from '../../app/components/RadioCard.vue';
import { defaultStationAntennaStore } from '../../app/utils/antenna-station.ts';
import { DEV_FIXTURE_SERIAL_PORT } from '../../app/utils/add-to-radio-dev-fixture.ts';
import type { SavedRadio } from '../../app/utils/saved-radios.ts';

const baseRadio: SavedRadio = {
  id: 'guest-1',
  name: 'UV-5R',
  manufacturer: 'Baofeng',
  model: 'baofeng-uv5r',
  serialPort: '/dev/ttyUSB0',
  createdAt: 0,
  updatedAt: 0,
};

const stubs = {
  RadioWorkspace: defineComponent({ template: '<div />' }),
  RadioProgressDialog: defineComponent({ template: '<div />' }),
  MenuCaptureStopSessionDialog: defineComponent({ template: '<div />' }),
  RadioCardSessionControl: defineComponent({ template: '<div />' }),
  DriverTrustBadges: defineComponent({ template: '<div />' }),
  UIcon: defineComponent({ template: '<span />' }),
  UAlert: defineComponent({ template: '<div />' }),
  UButton: defineComponent({
    props: ['label', 'icon', 'color', 'variant', 'size'],
    emits: ['click'],
    template:
      '<button type="button" :data-icon="icon" :data-color="color" :data-variant="variant" :data-size="size" @click="$emit(\'click\')">{{ label }}</button>',
  }),
};

let memoryUnsaved = ref(false);

function mountCard(props: { guest?: boolean; radio?: SavedRadio }) {
  return mount(RadioCard, {
    props: {
      radio: props.radio ?? baseRadio,
      focused: false,
      fill: false,
      guest: props.guest,
    },
    global: { stubs },
    attachTo: document.body,
  });
}

function saveRadioButton(wrapper: ReturnType<typeof mountCard>) {
  return wrapper.findAll('button').find((button) => button.text() === 'Save radio');
}

describe('RadioCard guest header', () => {
  beforeEach(() => {
    vi.stubGlobal('useRadioBoard', () => ({
      moveCardInSidebarOrder: vi.fn(),
    }));
    memoryUnsaved = ref(false);
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => ref(typeof init === 'function' ? init() : undefined));
    vi.stubGlobal('provide', () => {});
    vi.stubGlobal('useTemplateRef', () => ref(null));
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      memoryUnsaved,
      menuCaptureActive: () => false,
    }));
    vi.stubGlobal('useMenuCapture', () => ({
      session: ref(undefined),
    }));
    vi.stubGlobal('useMenuCaptureStopSessionState', () => ({
      dialogOpen: ref(false),
    }));
    vi.stubGlobal('useStationAntennas', () => ({
      stations: ref([]),
      store: ref(defaultStationAntennaStore()),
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
    document.body.innerHTML = '';
  });

  it('shows a prominent Save radio button for a guest with a real port', async () => {
    const wrapper = mountCard({ guest: true });

    expect(wrapper.text()).not.toContain('Not saved');

    const button = saveRadioButton(wrapper);
    expect(button).toBeTruthy();
    expect(button!.attributes('data-color')).toBe('primary');
    expect(button!.attributes('data-variant')).toBe('solid');
    expect(button!.attributes('data-size')).toBe('md');
    expect(button!.attributes('data-icon')).toBe('i-lucide-bookmark-plus');

    await button!.trigger('click');
    expect(wrapper.emitted('saveRadio')).toHaveLength(1);
  });

  it('hides Save radio on dev fixture ports', () => {
    const wrapper = mountCard({
      guest: true,
      radio: { ...baseRadio, serialPort: DEV_FIXTURE_SERIAL_PORT },
    });

    expect(saveRadioButton(wrapper)).toBeUndefined();
  });

  it('hides Save radio on saved cards', () => {
    const wrapper = mountCard({ guest: false });

    expect(saveRadioButton(wrapper)).toBeUndefined();
  });

  it('keeps truncate on a long name with Save radio still visible', () => {
    const wrapper = mountCard({
      guest: true,
      radio: { ...baseRadio, name: 'A'.repeat(200) },
    });

    expect(wrapper.find('p.truncate.text-sm').exists()).toBe(true);
    expect(saveRadioButton(wrapper)).toBeTruthy();
  });

  it('shows Unsaved changes instead of Unsaved alone', () => {
    memoryUnsaved.value = true;

    const wrapper = mountCard({ guest: true });
    expect(wrapper.text()).toContain('· Unsaved changes');
    expect(wrapper.text()).not.toMatch(/· Unsaved(?! changes)/);
  });
});
