// @vitest-environment happy-dom
import { computed, defineComponent, h, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DriverEditor from '../../app/components/driver/DriverEditor.vue';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { exampleDriverDraft } from '../../app/utils/driver-draft.ts';

const saveDriverJsonFile = vi.fn();
const writeTextFile = vi.fn();
const invoke = vi.fn();

vi.mock('../../app/utils/driver-file-io.ts', () => ({
  openDriverJsonFile: vi.fn(),
  readInstalledDriverJson: vi.fn(),
  saveDriverJsonFile: (...args: unknown[]) => saveDriverJsonFile(...args),
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));

vi.mock('../../app/utils/radio-memory-file-io.ts', async (importOriginal) => {
  const actual = await importOriginal<object>();
  return {
    ...actual,
    isTauriRuntime: () => true,
    writeTextFile: (...args: unknown[]) => writeTextFile(...args),
  };
});

describe('DriverEditor save', () => {
  const draft = ref(exampleDriverDraft());
  const document = ref({
    origin: 'file' as const,
    filePath: '/tmp/driver.json',
    fileName: 'driver.json',
    savedSnapshot: compileDriverDraft(exampleDriverDraft()).json,
  });
  const markSaved = vi.fn((path: string, name: string, json: string) => {
    document.value = { ...document.value, filePath: path, fileName: name, savedSnapshot: json };
  });

  beforeEach(() => {
    draft.value = exampleDriverDraft();
    document.value = {
      origin: 'file',
      filePath: '/tmp/driver.json',
      fileName: 'driver.json',
      savedSnapshot: compileDriverDraft(draft.value).json,
    };
    saveDriverJsonFile.mockReset();
    writeTextFile.mockReset();
    invoke.mockReset();
    markSaved.mockClear();
    writeTextFile.mockResolvedValue(undefined);
    invoke.mockImplementation(async (command: string) => {
      if (command === 'load_text_file') {
        return '{}';
      }

      throw new Error(`unexpected ${command}`);
    });
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', (value: unknown) => ref(value));
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onMounted', (fn: () => void) => fn());
    vi.stubGlobal('onBeforeUnmount', vi.fn());
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
    vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
    vi.stubGlobal('useConfirmDialog', () => ({ confirmDialog: vi.fn() }));
    vi.stubGlobal('useDriverEditorActions', () => ({ register: vi.fn(), clear: vi.fn() }));
    vi.stubGlobal('useDriverDraft', () => ({
      draft,
      document,
      fileMissing: ref(false),
      compiled: computed(() => compileDriverDraft(draft.value)),
      section: ref('setup'),
      replaceDraft: vi.fn(),
      markSaved,
      markFileMissing: vi.fn(),
      isDirty: () => false,
      patch: vi.fn(),
    }));
    vi.stubGlobal('useRadio', () => ({ configurations: ref([]) }));
    vi.stubGlobal('useDeveloperPanels', () => ({
      panels: ref({ radioDebug: true, driverDevelopment: true }),
    }));
    vi.stubGlobal('useState', (_key: string, init?: () => unknown) => ref(typeof init === 'function' ? init() : false));
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.unstubAllGlobals();
  });

  function mountEditor() {
    return mount(DriverEditor, {
      global: {
        stubs: {
          AppPage: { template: '<div><slot name="primary" /><slot /></div>' },
          DriverDocumentStatus: true,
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
          UDropdownMenu: true,
          UButton: defineComponent({
            name: 'UButton',
            emits: ['click'],
            setup(_props, { emit, attrs }) {
              return () =>
                h('button', {
                  type: 'button',
                  'data-test': attrs['data-test'],
                  onClick: () => emit('click'),
                });
            },
          }),
          UBadge: true,
        },
      },
    });
  }

  it('writes back to filePath without a dialog', async () => {
    const wrapper = mountEditor();
    await wrapper.find('[data-test="driver-save"]').trigger('click');
    await flushPromises();

    const expected = compileDriverDraft(draft.value).json;
    expect(writeTextFile).toHaveBeenCalledWith('/tmp/driver.json', expected);
    expect(saveDriverJsonFile).not.toHaveBeenCalled();
  });

  it('opens the dialog when no file path is set', async () => {
    document.value = { origin: 'new', savedSnapshot: compileDriverDraft(draft.value).json };
    saveDriverJsonFile.mockResolvedValue('/tmp/new.json');
    const wrapper = mountEditor();
    await wrapper.find('[data-test="driver-save"]').trigger('click');
    await flushPromises();

    expect(saveDriverJsonFile).toHaveBeenCalledWith(
      compileDriverDraft(draft.value).json,
      expect.stringMatching(/\.json$/),
    );
  });

  it('keeps dirty state when write fails', async () => {
    writeTextFile.mockRejectedValue(new Error('disk full'));
    draft.value = { ...exampleDriverDraft(), description: 'dirty' };
    document.value.savedSnapshot = compileDriverDraft(exampleDriverDraft()).json;
    const wrapper = mountEditor();
    await wrapper.find('[data-test="driver-save"]').trigger('click');
    await flushPromises();
    expect(markSaved).not.toHaveBeenCalled();
  });
});