// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, ref, shallowRef, watch } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SavedRadioEditor from '../../app/components/SavedRadioEditor.vue';
import { defaultStationAntennaStore } from '../../app/utils/antenna-station.ts';
import type { SavedRadio } from '../../app/utils/saved-radios.ts';

vi.mock('tauri-plugin-serialplugin-api', () => ({
  SerialPort: { available_ports: vi.fn(async () => ({})) },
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

const passthrough = (name: string) =>
  defineComponent({
    name,
    setup(_props, { slots }) {
      return () => h('div', slots.default?.());
    },
  });

const stubs = {
  UModal: defineComponent({
    name: 'UModal',
    props: ['open', 'title', 'description'],
    setup(props, { slots }) {
      return () => (props.open ? h('div', [slots.body?.(), slots.footer?.()]) : null);
    },
  }),
  UFormField: defineComponent({
    name: 'UFormField',
    props: ['label', 'error', 'description', 'required'],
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
  USelectMenu: passthrough('USelectMenu'),
  USelect: passthrough('USelect'),
  UTooltip: passthrough('UTooltip'),
};

async function openEditor(radio?: SavedRadio) {
  const wrapper = mount(SavedRadioEditor, {
    props: { open: false, radio },
    global: { stubs },
  });
  await wrapper.setProps({ open: true });
  await nextTick();
  return wrapper;
}

function nameField(wrapper: Awaited<ReturnType<typeof openEditor>>) {
  return wrapper.find('label[data-label="Name"]');
}

function confirmButton(wrapper: Awaited<ReturnType<typeof openEditor>>, label: string) {
  return wrapper.findAll('button').find((button) => button.text() === label)!;
}

describe('SavedRadioEditor live name check', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useRadio', () => ({ configurations: ref([]), manufacturers: ref([]) }));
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

  it('keeps Add disabled with no error while the name is blank', async () => {
    const wrapper = await openEditor();

    expect(confirmButton(wrapper, 'Add').attributes('disabled')).toBeDefined();
    expect(nameField(wrapper).find('.field-error').exists()).toBe(false);

    await nameField(wrapper).find('input').setValue('   ');

    expect(confirmButton(wrapper, 'Add').attributes('disabled')).toBeDefined();
    expect(nameField(wrapper).find('.field-error').exists()).toBe(false);
  });

  it('shows the duplicate error as the name is typed and keeps Add disabled', async () => {
    const wrapper = await openEditor();

    await nameField(wrapper).find('input').setValue(' mobile ');

    expect(nameField(wrapper).find('.field-error').text()).toBe('A radio already uses this name');
    expect(confirmButton(wrapper, 'Add').attributes('disabled')).toBeDefined();
  });

  it('enables Add for a unique name', async () => {
    const wrapper = await openEditor();

    await nameField(wrapper).find('input').setValue('Base');

    expect(nameField(wrapper).find('.field-error').exists()).toBe(false);
    expect(confirmButton(wrapper, 'Add').attributes('disabled')).toBeUndefined();
  });

  it('does not flag a radio being edited against its own name', async () => {
    const wrapper = await openEditor(mobile);

    expect(nameField(wrapper).find('.field-error').exists()).toBe(false);
    expect(confirmButton(wrapper, 'Save').attributes('disabled')).toBeUndefined();
  });
});
