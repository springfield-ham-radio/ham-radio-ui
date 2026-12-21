// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RadioPortDialog from '../../app/components/RadioPortDialog.vue';
import RadioConnectionDialog from '../../app/components/RadioConnectionDialog.vue';
import RadioDirectReadDialog from '../../app/components/RadioDirectReadDialog.vue';
import SavedRadioEditor from '../../app/components/SavedRadioEditor.vue';
import type { LoadedRadioConfig } from '../../app/utils/radio-catalog-db.ts';
import { defaultStationAntennaStore } from '../../app/utils/antenna-station.ts';

const listSerialPorts = vi.fn(async () => ({ paths: ['/dev/ttyUSB0'], info: {} }));

vi.mock('../../app/utils/serial-port-info.ts', () => ({
  listSerialPorts: () => listSerialPorts(),
}));

vi.mock('../../app/utils/sniffer-local-capture.ts', () => ({
  useSnifferLocalCaptureState: () => ({
    vendorPort: ref(undefined),
  }),
  mergeSnifferVirtualPortItems: (items: unknown[]) => items,
}));

vi.mock('../../app/utils/serial-idle-hold.ts', () => ({
  holdSerialPortInactive: vi.fn(async () => undefined),
  releaseSerialPortHold: vi.fn(async () => undefined),
}));

vi.mock('tauri-plugin-serialplugin-api', () => ({
  SerialPort: { available_ports: vi.fn(async () => ({})) },
}));

const selectedConfig = shallowRef<LoadedRadioConfig | undefined>(undefined);

vi.mock('../../app/composables/useRadioConnectionForm.ts', () => ({
  useRadioConnectionForm: () => ({
    isLoading: ref(false),
    error: ref(undefined),
    selectedManufacturer: ref('Kenwood'),
    selectedRadio: ref(undefined),
    selectedPort: ref(undefined),
    selectedBaudRate: ref(undefined),
    ports: ref([]),
    loadingPorts: ref(false),
    portHardwareByPath: ref({}),
    availableManufacturers: ref(['Kenwood']),
    models: ref([]),
    baudRateItems: ref([]),
    showBaudRate: ref(false),
    canSubmit: ref(false),
    openModulesInstall: vi.fn(),
    loadPorts: vi.fn(async () => undefined),
    takeSelection: vi.fn(async () => undefined),
    selectedConfig,
  }),
}));

const tmD710aConfig = {
  id: { manufacturer: 'Kenwood', name: 'TM-D710A', model: 'kenwood-tm-d710a' },
  serialConfig: { baudRate: 19200 },
  readMessage: { title: 'Use the body PC port.' },
} satisfies LoadedRadioConfig;

const thD74Config = {
  id: { manufacturer: 'Kenwood', name: 'TH-D74', model: 'kenwood-th-d74' },
  serialConfig: { baudRate: 57600 },
  readMessage: {
    title: 'Micro-USB programming port',
    body: 'Use the micro-USB data port.\nNot the Kenwood charging-only cable.',
  },
} satisfies LoadedRadioConfig;

const uv5rConfig = {
  id: { manufacturer: 'Baofeng', name: 'UV-5R', model: 42 },
  serialConfig: { baudRate: 9600, baudRates: [9600, 19200] },
} satisfies LoadedRadioConfig;

const UAlert = defineComponent({
  name: 'UAlert',
  props: ['title', 'description'],
  setup(props, { slots }) {
    return () =>
      h('div', { class: 'u-alert', 'data-has-description': slots.description ? 'true' : 'false' }, [
        h('p', { class: 'alert-title' }, props.title as string),
        slots.description ? h('div', { class: 'alert-description' }, slots.description()) : null,
      ]);
  },
});

const modalStub = defineComponent({
  name: 'UModal',
  props: ['open'],
  setup(props, { slots }) {
    return () =>
      props.open
        ? h('div', { class: 'u-modal' }, [
            slots.body?.(),
            slots.footer?.({ close: () => undefined }),
          ])
        : null;
  },
});

describe('setup alert mounts', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('onMounted', onMounted);
    vi.stubGlobal('useSlots', () => ({}));
    vi.stubGlobal('useCatPortLock', () => ({
      holdersByPath: ref({}),
      lockedPorts: ref([]),
    }));
    selectedConfig.value = undefined;
    listSerialPorts.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('RadioPortDialog renders title-only setup alerts without a description slot', async () => {
    const wrapper = mount(RadioPortDialog, {
      props: {
        open: true,
        title: 'Connect CAT',
        setupAlert: {
          title: 'Use the body PC port.',
          color: 'info',
          icon: 'i-lucide-info',
        },
      },
      global: {
        stubs: {
          UModal: modalStub,
          UAlert,
          UFormField: defineComponent({ template: '<div><slot /></div>' }),
          USelectMenu: true,
          UButton: true,
          UTooltip: true,
          SerialPortProlificHint: true,
          SerialPortFinderOpenButton: true,
        },
      },
    });

    await flushPromises();

    const alert = wrapper.get('.u-alert');
    expect(alert.get('.alert-title').text()).toBe('Use the body PC port.');
    expect(alert.attributes('data-has-description')).toBe('false');
    expect(alert.find('.alert-description').exists()).toBe(false);
  });

  it('RadioDirectReadDialog renders title-only alerts without a description slot', async () => {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([tmD710aConfig]),
      manufacturers: ref(['Kenwood']),
      transferBusyPorts: ref([]),
    }));

    const USelectMenu = defineComponent({
      name: 'USelectMenu',
      props: ['modelValue', 'placeholder'],
      emits: ['update:modelValue'],
      setup(props, { emit }) {
        onMounted(() => {
          if (props.placeholder === 'Select manufacturer') {
            emit('update:modelValue', 'Kenwood');
          }

          if (props.placeholder === 'Select model') {
            emit('update:modelValue', String(tmD710aConfig.id.model));
          }
        });

        return () => h('div');
      },
    });

    const wrapper = mount(RadioDirectReadDialog, {
      props: { open: true },
      global: {
        stubs: {
          UModal: modalStub,
          UAlert,
          UFormField: defineComponent({
            props: ['label'],
            template: '<div class="field" :data-label="label"><slot /></div>',
          }),
          USelectMenu,
          USelect: true,
          UButton: true,
          UTooltip: true,
          SerialPortProlificHint: true,
          SerialPortFinderOpenButton: true,
        },
      },
    });

    await flushPromises();

    const alert = wrapper.get('.u-alert');
    expect(alert.get('.alert-title').text()).toBe('Use the body PC port.');
    expect(alert.attributes('data-has-description')).toBe('false');
  });

  it('RadioConnectionDialog shows the CAT alert when a model is selected and hides it otherwise', async () => {
    selectedConfig.value = tmD710aConfig;

    const wrapper = mount(RadioConnectionDialog, {
      props: {
        open: true,
        title: 'Connect CAT',
        description: 'Pick a port.',
        confirmLabel: 'Connect',
      },
      global: {
        stubs: {
          UModal: modalStub,
          UAlert,
          UFormField: defineComponent({ template: '<div><slot /></div>' }),
          USelectMenu: true,
          USelect: true,
          UButton: true,
          UTooltip: true,
          SerialPortProlificHint: true,
          SerialPortFinderOpenButton: true,
        },
      },
    });

    expect(wrapper.get('.u-alert').get('.alert-title').text()).toBe('Use the body PC port.');

    selectedConfig.value = undefined;
    await flushPromises();
    expect(wrapper.find('.u-alert').exists()).toBe(false);
  });
});

describe('SavedRadioEditor memory serial port hint', () => {
  const editorStubs = {
    UModal: modalStub,
    UFormField: defineComponent({
      name: 'UFormField',
      props: ['label', 'description', 'error'],
      setup(props, { slots }) {
        return () =>
          h('label', { class: 'u-form-field', 'data-label': props.label, 'data-description': props.description }, [
            props.error ? h('span', { class: 'field-error' }, props.error as string) : null,
            slots.default?.(),
          ]);
      },
    }),
    UInput: defineComponent({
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
      props: ['label', 'disabled'],
      emits: ['click'],
      setup(props, { emit }) {
        return () =>
          h('button', { type: 'button', disabled: props.disabled === true, onClick: () => emit('click') }, props.label as string);
      },
    }),
    USelectMenu: defineComponent({
      props: ['modelValue'],
      setup(props) {
        return () => h('div', { class: 'u-select-menu', 'data-value': String(props.modelValue ?? '') });
      },
    }),
    USelect: defineComponent({
      props: ['modelValue'],
      setup(props) {
        return () => h('div', { class: 'u-select', 'data-value': String(props.modelValue ?? '') });
      },
    }),
    UTooltip: defineComponent({
      setup(_props, { slots }) {
        return () => h('div', slots.default?.());
      },
    }),
    SerialPortProlificHint: true,
    SerialPortFinderOpenButton: true,
  };

  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('onMounted', onMounted);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
    vi.stubGlobal('useStationAntennas', () => ({
      stations: ref([]),
      antennas: ref([]),
      store: ref(defaultStationAntennaStore()),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function memoryPortDescriptionForConfig(config: LoadedRadioConfig): Promise<string | undefined> {
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([config]),
      manufacturers: ref([config.id.manufacturer]),
    }));

    const wrapper = mount(SavedRadioEditor, {
      props: {
        open: false,
        initialManufacturer: config.id.manufacturer,
        initialModel: String(config.id.model),
      },
      global: { stubs: editorStubs },
    });
    await wrapper.setProps({ open: true });
    await flushPromises();

    const field = wrapper.find('label[data-label="Memory serial port"]');
    return field.attributes('data-description');
  }

  it('shows the TM-D710A body PC port hint', async () => {
    await expect(memoryPortDescriptionForConfig(tmD710aConfig)).resolves.toBe('Use the body PC port.');
  });

  it('shows the TH-D74 programming hint instead of TM-D710 APRS wording', async () => {
    await expect(memoryPortDescriptionForConfig(thD74Config)).resolves.toBe('Use the micro-USB data port.');
  });

  it('shows generic wording when the driver has no readMessage', async () => {
    await expect(memoryPortDescriptionForConfig(uv5rConfig)).resolves.toBe(
      'Used when you connect. You can pick a different port at that time.',
    );
  });
});