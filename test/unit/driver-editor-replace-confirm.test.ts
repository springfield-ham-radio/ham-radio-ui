// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DriverEditor from '../../app/components/driver/DriverEditor.vue';
import { createDriverDraft } from '../../app/utils/driver-draft.ts';

const openDriverJsonFile = vi.fn(async () => '{"id":{"manufacturer":"X","model":"x","name":"X"}}');

vi.mock('../../app/utils/driver-file-io.ts', () => ({
  openDriverJsonFile: () => openDriverJsonFile(),
  saveDriverJsonFile: vi.fn(async () => undefined),
}));

const installedConfig = {
  id: { manufacturer: 'Test', model: 'test-radio', name: 'Test Radio' },
  version: '1.0.0',
  description: 'Installed',
  capabilities: {
    memoryRead: true,
    memoryWrite: false,
    channelProgramming: false,
    settingsProgramming: false,
  },
  serialConfig: { baudRate: 9600, dataBits: 8, stopBits: 1, parity: 'none' as const },
  readMemory: [{ send: ['0x50'], expect: ['0x06'] }],
};

function dirtyDraft() {
  const draft = createDriverDraft();
  draft.model = 'in-progress';
  draft.manufacturer = 'Keep';
  draft.name = 'Keep Me';
  return draft;
}

describe('DriverEditor replace confirmation', () => {
  const draft = ref(dirtyDraft());
  const replaceDraft = vi.fn((next: typeof draft.value) => {
    draft.value = next;
  });
  const toastAdd = vi.fn();
  let confirmMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    draft.value = dirtyDraft();
    replaceDraft.mockClear();
    openDriverJsonFile.mockClear();
    toastAdd.mockClear();
    confirmMock = vi.fn(() => Promise.resolve(false));
    vi.stubGlobal('confirm', confirmMock);
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', (value: unknown) => ref(value));
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useToast', () => ({ add: toastAdd }));
    vi.stubGlobal('useDriverDraft', () => ({
      draft,
      compiled: computed(() => ({ json: '{}', errorCount: 0, document: {}, issues: [] })),
      section: ref('setup'),
      replaceDraft,
    }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([installedConfig]),
    }));
    vi.stubGlobal('useDeveloperPanels', () => ({
      panels: ref({ radioDebug: true, driverDevelopment: true }),
    }));
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => ref(typeof init === 'function' ? init() : false));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountEditor() {
    const buttonStub = defineComponent({
      name: 'UButton',
      props: ['label', 'ariaLabel'],
      emits: ['click'],
      setup(props, { emit }) {
        return () =>
          h(
            'button',
            {
              type: 'button',
              'aria-label': (props.ariaLabel ?? props.label) as string,
              onClick: () => emit('click'),
            },
            props.label as string,
          );
      },
    });

    return mount(DriverEditor, {
      global: {
        stubs: {
          AppPage: { template: '<div><slot name="secondary" /><slot /></div>' },
          ContentToolbar: { template: '<div><slot /></div>' },
          UTabs: true,
          UAlert: true,
          USplitter: true,
          DriverSetupForm: true,
          DriverChannelSchemaForm: true,
          DriverMemoryMapForm: true,
          DriverDebugForm: true,
          DriverInspector: true,
          DriverPaneHandle: true,
          DriverProtocolEditor: true,
          UButton: buttonStub,
          UDropdownMenu: defineComponent({
            name: 'UDropdownMenu',
            props: ['items'],
            template: '<div data-test="start-from-menu"><slot /></div>',
          }),
          USelectMenu: defineComponent({
            name: 'USelectMenu',
            props: ['modelValue'],
            emits: ['update:modelValue'],
            setup(_props, { emit }) {
              return () =>
                h('button', {
                  type: 'button',
                  'data-test': 'load-installed',
                  onClick: () => emit('update:modelValue', 'test-radio'),
                });
            },
          }),
        },
      },
    });
  }

  it('does not import, start blank, load example, or load installed when confirm is declined', async () => {
    const wrapper = mountEditor();
    const menu = wrapper.findComponent({ name: 'UDropdownMenu' });
    const startItems = menu.props('items') as Array<Array<{ label: string; onSelect: () => void }>>;

    await wrapper.find('[aria-label="Import driver"]').trigger('click');
    await flushPromises();

    const newItem = startItems[0]?.find((entry) => entry.label === 'New');
    const exampleItem = startItems[0]?.find((entry) => entry.label === 'Example');
    newItem?.onSelect();
    exampleItem?.onSelect();
    await wrapper.find('[data-test="load-installed"]').trigger('click');
    await flushPromises();

    expect(confirmMock).toHaveBeenCalled();
    expect(openDriverJsonFile).not.toHaveBeenCalled();
    expect(replaceDraft).not.toHaveBeenCalled();
    expect(draft.value.model).toBe('in-progress');
  });

  it('opens the import file picker when confirm is accepted', async () => {
    confirmMock.mockImplementation(() => Promise.resolve(true));
    const wrapper = mountEditor();

    await wrapper.find('[aria-label="Import driver"]').trigger('click');
    await flushPromises();

    expect(confirmMock).toHaveBeenCalled();
    expect(openDriverJsonFile).toHaveBeenCalledOnce();
  });

  it('replaces the draft for New when confirm is accepted', async () => {
    confirmMock.mockImplementation(() => Promise.resolve(true));
    const wrapper = mountEditor();
    const menu = wrapper.findComponent({ name: 'UDropdownMenu' });
    const newItem = (menu.props('items') as Array<Array<{ label: string; onSelect: () => void }>>)[0]?.find(
      (entry) => entry.label === 'New',
    );

    newItem?.onSelect();
    await flushPromises();

    expect(replaceDraft).toHaveBeenCalledOnce();
    expect(replaceDraft.mock.calls[0]?.[0].model).toBe('');
  });

  it('replaces the draft with the example when confirm is accepted', async () => {
    confirmMock.mockImplementation(() => Promise.resolve(true));
    const wrapper = mountEditor();
    const menu = wrapper.findComponent({ name: 'UDropdownMenu' });
    const exampleItem = (menu.props('items') as Array<Array<{ label: string; onSelect: () => void }>>)[0]?.find(
      (entry) => entry.label === 'Example',
    );

    exampleItem?.onSelect();
    await flushPromises();

    expect(replaceDraft).toHaveBeenCalledOnce();
    expect(replaceDraft.mock.calls[0]?.[0].manufacturer).toBe('Example');
  });
});