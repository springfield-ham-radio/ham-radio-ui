// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, ref, shallowRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SavedRadioEditor from '../../app/components/SavedRadioEditor.vue';
import { defaultStationAntennaStore } from '../../app/utils/antenna-station.ts';
import type { SavedRadio } from '../../app/utils/saved-radios.ts';

vi.mock('tauri-plugin-serialplugin-api', () => ({
  SerialPort: { available_ports: vi.fn(async () => ({ '/dev/ttyUSB1': 'USB' })) },
}));

const mobile: SavedRadio = {
  id: 'mobile',
  name: 'Mobile',
  manufacturer: 'Kenwood',
  model: 'kenwood-tm-d710a',
  serialPort: '/dev/ttyUSB0',
  createdAt: 1,
  updatedAt: 1,
};

const uv5rConfig = {
  id: { manufacturer: 'Baofeng', name: 'UV-5R', model: 42 },
  serialConfig: { baudRate: 9600, baudRates: [9600, 19200] },
};

const stubs = {
  UModal: defineComponent({
    name: 'UModal',
    props: ['open'],
    setup(props, { slots }) {
      return () => (props.open ? h('div', [slots.body?.(), slots.footer?.()]) : null);
    },
  }),
  UFormField: defineComponent({
    name: 'UFormField',
    props: ['label', 'error'],
    setup(props, { slots }) {
      return () =>
        h('label', { class: 'u-form-field', 'data-label': props.label }, [
          props.error ? h('span', { class: 'field-error' }, props.error as string) : null,
          slots.default?.(),
        ]);
    },
  }),
  UInput: defineComponent({
    name: 'UInput',
    props: ['modelValue'],
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      return () =>
        h('input', {
          value: props.modelValue as string,
          onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value),
        });
    },
  }),
  UButton: defineComponent({
    name: 'UButton',
    props: ['label', 'disabled'],
    emits: ['click'],
    setup(props, { emit }) {
      return () =>
        h('button', { type: 'button', disabled: props.disabled === true, onClick: () => emit('click') }, props.label as string);
    },
  }),
  USelectMenu: defineComponent({
    name: 'USelectMenu',
    props: ['disabled', 'modelValue'],
    setup(props) {
      return () => h('div', { class: 'u-select-menu', 'data-disabled': props.disabled === true ? 'true' : 'false' });
    },
  }),
  USelect: defineComponent({
    name: 'USelect',
    props: ['modelValue'],
    setup(props) {
      return () => h('div', { class: 'u-select', 'data-value': String(props.modelValue ?? '') });
    },
  }),
  UTooltip: defineComponent({
    name: 'UTooltip',
    setup(_props, { slots }) {
      return () => h('div', slots.default?.());
    },
  }),
};

async function openCreate(props: Record<string, unknown> = {}) {
  const wrapper = mount(SavedRadioEditor, {
    props: { open: false, ...props },
    global: { stubs },
  });
  await wrapper.setProps({ open: true });
  await nextTick();
  return wrapper;
}

describe('SavedRadioEditor create prefill', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([uv5rConfig]),
      manufacturers: ref(['Baofeng']),
    }));
    vi.stubGlobal('useSavedRadios', () => ({ radios: ref([mobile]) }));
    vi.stubGlobal('useStationAntennas', () => ({
      stations: ref([]),
      antennas: ref([]),
      store: ref(defaultStationAntennaStore()),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('emits a prefilled draft on Add', async () => {
    const wrapper = await openCreate({
      initialName: 'UV-5R',
      initialManufacturer: 'Baofeng',
      initialModel: '42',
      initialSerialPort: '/dev/ttyUSB1',
      initialBaudRate: 19200,
    });

    const add = wrapper.findAll('button').find((button) => button.text() === 'Add');
    await add!.trigger('click');

    const save = wrapper.emitted('save');
    expect(save).toBeTruthy();
    const [draft] = save![0] as [{ name: string; manufacturer: string; model: string; serialPort: string; baudRate: number }];
    expect(draft).toMatchObject({
      name: 'UV-5R',
      manufacturer: 'Baofeng',
      model: '42',
      serialPort: '/dev/ttyUSB1',
      baudRate: 19200,
    });
  });

  it('shows duplicate-name error immediately when initialName collides', async () => {
    const wrapper = await openCreate({ initialName: 'Mobile' });
    const nameField = wrapper.find('label[data-label="Name"]');

    expect(nameField.find('.field-error').text()).toBe('A radio already uses this name');
    const add = wrapper.findAll('button').find((button) => button.text() === 'Add');
    expect(add!.attributes('disabled')).toBeDefined();
  });

  it('ignores initial props in edit mode', async () => {
    const wrapper = await openCreate({
      radio: mobile,
      initialName: 'Other',
      initialManufacturer: 'Baofeng',
      initialModel: '42',
      initialSerialPort: '/dev/ttyUSB9',
    });

    const nameField = wrapper.find('label[data-label="Name"]');
    expect(nameField.find('input').element.value).toBe('Mobile');

    const save = wrapper.findAll('button').find((button) => button.text() === 'Save');
    await save!.trigger('click');

    const [draft] = wrapper.emitted('save')![0] as [{ name: string; manufacturer: string; model: string; serialPort: string }];
    expect(draft).toMatchObject({
      name: 'Mobile',
      manufacturer: 'Kenwood',
      model: 'kenwood-tm-d710a',
      serialPort: '/dev/ttyUSB0',
    });
  });

  it('disables manufacturer and model when lockModel is set', async () => {
    const wrapper = await openCreate({
      lockModel: true,
      initialManufacturer: 'Baofeng',
      initialModel: '42',
      initialName: 'HT',
    });

    const menus = wrapper.findAll('.u-select-menu');
    expect(menus.length).toBeGreaterThanOrEqual(2);
    expect(menus[0]!.attributes('data-disabled')).toBe('true');
    expect(menus[1]!.attributes('data-disabled')).toBe('true');
  });
});