// @vitest-environment happy-dom
import { computed, defineComponent, h, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  UIcon: defineComponent({ template: '<span />' }),
  UAlert: defineComponent({ template: '<div />' }),
  UBadge: defineComponent({
    props: ['label'],
    template: '<span class="u-badge">{{ label }}</span>',
  }),
  UTooltip: defineComponent({
    props: ['text'],
    template: '<span class="u-tooltip" :data-tooltip="text"><slot /></span>',
  }),
  UButton: defineComponent({
    props: ['label'],
    emits: ['click'],
    template: '<button type="button" @click="$emit(\'click\')">{{ label }}</button>',
  }),
};

function mountCard(props: { guest?: boolean; radio?: SavedRadio; memoryUnsaved?: boolean }) {
  const memoryUnsaved = ref(props.memoryUnsaved ?? false);
  return mount(RadioCard, {
    props: {
      radio: props.radio ?? baseRadio,
      focused: false,
      fill: false,
      guest: props.guest,
    },
    global: {
      stubs,
      provide: {},
    },
    attachTo: document.body,
  });
}

describe('RadioCard guest header', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('provide', () => {});
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      memoryUnsaved: ref(false),
    }));
    vi.stubGlobal('useStationAntennas', () => ({
      stations: ref([]),
      store: ref(defaultStationAntennaStore()),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('shows Not saved and Save radio for a guest with a real port', async () => {
    const memoryUnsaved = ref(false);
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      memoryUnsaved,
    }));

    const wrapper = mountCard({ guest: true });

    expect(wrapper.find('.u-badge').text()).toBe('Not saved');
    expect(wrapper.find('.u-tooltip').attributes('data-tooltip')).toContain('Save radio to keep it');

    const saveButton = wrapper.findAll('button').find((button) => button.text() === 'Save radio');
    expect(saveButton).toBeTruthy();
    await saveButton!.trigger('click');
    expect(wrapper.emitted('saveRadio')).toHaveLength(1);
  });

  it('hides Save radio on dev fixture ports but keeps Not saved', () => {
    const wrapper = mountCard({
      guest: true,
      radio: { ...baseRadio, serialPort: DEV_FIXTURE_SERIAL_PORT },
    });

    expect(wrapper.find('.u-badge').text()).toBe('Not saved');
    expect(wrapper.findAll('button').some((button) => button.text() === 'Save radio')).toBe(false);
  });

  it('hides guest chrome on saved cards', () => {
    const wrapper = mountCard({ guest: false });

    expect(wrapper.find('.u-badge').exists()).toBe(false);
    expect(wrapper.findAll('button').some((button) => button.text() === 'Save radio')).toBe(false);
  });

  it('shows Unsaved changes instead of Unsaved alone', () => {
    const memoryUnsaved = ref(true);
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      memoryUnsaved,
    }));

    const wrapper = mountCard({ guest: true });
    expect(wrapper.text()).toContain('· Unsaved changes');
    expect(wrapper.text()).not.toMatch(/· Unsaved(?! changes)/);
  });
});