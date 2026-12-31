// @vitest-environment happy-dom
import { computed, defineComponent, h, ref, watch } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DriverEditor from '../../app/components/driver/DriverEditor.vue';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { exampleDriverDraft, type DriverDraft } from '../../app/utils/driver-draft.ts';

const openDriverJsonFile = vi.fn();
const confirmDialog = vi.fn();

vi.mock('../../app/utils/driver-file-io.ts', () => ({
  openDriverJsonFile: () => openDriverJsonFile(),
  readInstalledDriverJson: vi.fn(),
  saveDriverJsonFile: vi.fn(async () => undefined),
}));

vi.mock('../../app/utils/radio-memory-file-io.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isTauriRuntime: () => false,
  writeTextFile: vi.fn(),
}));

let capturedOpenMenu: unknown[] = [];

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
  const draft = exampleDriverDraft();
  draft.description = 'edited';
  return draft;
}

type MenuEntry = { label: string; onSelect?: () => void; children?: MenuEntry[] };

function flattenMenu(groups: MenuEntry[][]): MenuEntry[] {
  return groups.flatMap((group) =>
    group.flatMap((entry) => (entry.children ? entry.children : [entry])),
  );
}

describe('DriverEditor open flow', () => {
  const draft = ref(dirtyDraft());
  const document = ref({ origin: 'example' as const, savedSnapshot: compileDriverDraft(exampleDriverDraft()).json });
  const replaceDraft = vi.fn((next: DriverDraft) => {
    draft.value = next;
  });
  const toastAdd = vi.fn();
  const isDirty = vi.fn(() => compileDriverDraft(draft.value).json !== document.value.savedSnapshot);

  beforeEach(() => {
    capturedOpenMenu = [];
    draft.value = dirtyDraft();
    document.value = {
      origin: 'example',
      savedSnapshot: compileDriverDraft(exampleDriverDraft()).json,
    };
    replaceDraft.mockClear();
    openDriverJsonFile.mockReset();
    confirmDialog.mockReset();
    toastAdd.mockClear();

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', (value: unknown) => ref(value));
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('onMounted', (fn: () => void) => fn());
    vi.stubGlobal('onBeforeUnmount', vi.fn());
    vi.stubGlobal('useToast', () => ({ add: toastAdd }));
    vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
    vi.stubGlobal('useConfirmDialog', () => ({ confirmDialog }));
    vi.stubGlobal('useDriverEditorActions', () => ({ register: vi.fn(), clear: vi.fn() }));
    vi.stubGlobal('useDriverDraft', () => ({
      draft,
      document,
      fileMissing: ref(false),
      compiled: computed(() => compileDriverDraft(draft.value)),
      section: ref('setup'),
      replaceDraft,
      markSaved: vi.fn(),
      markFileMissing: vi.fn(),
      isDirty,
      patch: vi.fn(),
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
    return mount(DriverEditor, {
      global: {
        stubs: {
          AppPage: { template: '<div><slot name="subtitle" /><slot name="secondary" /><slot /></div>' },
          DriverDocumentStatus: true,
          ContentToolbar: { template: '<div><slot /></div>' },
          UTabs: true,
          UAlert: true,
          USplitter: true,
          UButton: true,
          UBadge: true,
          UDropdownMenu: defineComponent({
            name: 'UDropdownMenu',
            props: ['items'],
            setup(props) {
              watch(
                () => props.items,
                (value) => {
                  capturedOpenMenu = value as unknown[];
                },
                { immediate: true },
              );
              return () => h('div', { 'data-test': 'open-menu' });
            },
          }),
          DriverSetupForm: true,
          DriverChannelSchemaForm: true,
          DriverMemoryMapForm: true,
          DriverDebugForm: true,
          DriverInspector: true,
          DriverPaneHandle: true,
          DriverProtocolEditor: true,
        },
      },
    });
  }

  it('opens a clean draft without a confirm dialog', async () => {
    document.value.savedSnapshot = compileDriverDraft(draft.value).json;
    mountEditor();
    await flushPromises();
    const blank = flattenMenu(capturedOpenMenu as MenuEntry[][]).find((item) => item.label === 'New blank driver');
    blank?.onSelect?.();
    await flushPromises();
    expect(confirmDialog).not.toHaveBeenCalled();
    expect(replaceDraft).toHaveBeenCalled();
  });

  it('asks to discard when replacing a dirty draft', async () => {
    confirmDialog.mockResolvedValue('cancel');
    openDriverJsonFile.mockResolvedValue({
      text: JSON.stringify(installedConfig),
      path: 'uv5r.json',
    });
    mountEditor();
    await flushPromises();
    const fileItem = flattenMenu(capturedOpenMenu as MenuEntry[][]).find((item) => item.label === 'Driver file…');
    fileItem?.onSelect?.();
    await flushPromises();

    expect(confirmDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Save changes before opening another driver?',
        actions: [{ id: 'discard', label: 'Discard changes and open', color: 'error' }],
      }),
    );
    expect(replaceDraft).not.toHaveBeenCalled();
  });

  it('replaces after discard', async () => {
    confirmDialog.mockResolvedValue('discard');
    openDriverJsonFile.mockResolvedValue({
      text: JSON.stringify(installedConfig),
      path: 'uv5r.json',
    });
    mountEditor();
    await flushPromises();
    const fileItem = flattenMenu(capturedOpenMenu as MenuEntry[][]).find((item) => item.label === 'Driver file…');
    fileItem?.onSelect?.();
    await flushPromises();
    expect(replaceDraft).toHaveBeenCalled();
  });
});