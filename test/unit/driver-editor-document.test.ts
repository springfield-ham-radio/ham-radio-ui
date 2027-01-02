// @vitest-environment happy-dom
import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DriverDocumentStatus from '../../app/components/driver/DriverDocumentStatus.vue';
import DriverEditor from '../../app/components/driver/DriverEditor.vue';
import { useDriverDraft } from '../../app/composables/useDriverDraft.ts';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { createDriverDraft, exampleDriverDraft, type DriverDraft } from '../../app/utils/driver-draft.ts';
import { writeStoredDriverEditor, type DriverDocumentState } from '../../app/utils/driver-document-state.ts';

const files = new Map<string, string>();
const savedFiles: Array<{ path: string; contents: string }> = [];
const dialogOpen = vi.fn();
const dialogSave = vi.fn();
const confirmDialog = vi.fn();
const toastAdd = vi.fn();
const routerPush = vi.fn();
let failWrites: Error | undefined;

vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (command: string, args: { path: string; contents?: string }) => {
    if (command === 'load_text_file') {
      const text = files.get(args.path);

      if (text === undefined) {
        throw new Error('No such file or directory');
      }

      return text;
    }

    if (command === 'save_text_file') {
      if (failWrites) {
        throw failWrites;
      }

      savedFiles.push({ path: args.path, contents: args.contents! });
      files.set(args.path, args.contents!);
      return undefined;
    }

    throw new Error(`unexpected ${command}`);
  },
}));

vi.mock('../../app/utils/radio-catalog-db.ts', () => ({ getRadioCatalogRecord: async () => undefined }));

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: () => dialogOpen(),
  save: (options: unknown) => dialogSave(options),
}));

function uv5rDraft(): DriverDraft {
  return { ...exampleDriverDraft(), manufacturer: 'Baofeng', name: 'UV-5R', model: 'uv5r' };
}

const UV5R_PATH = '/drivers/uv5r.json';
const UV5R_JSON = compileDriverDraft(uv5rDraft()).json;

type MenuEntry = { label?: string; onSelect?: () => unknown; children?: MenuEntry[] };

function useStateStub(): (key: string, init?: () => unknown) => Ref<unknown> {
  const states = new Map<string, Ref<unknown>>();
  return (key, init) => {
    if (!states.has(key)) {
      states.set(key, ref(init?.()));
    }

    return states.get(key)!;
  };
}

describe('DriverEditor document flow', () => {
  let menus: MenuEntry[][][];
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    localStorage.clear();
    files.clear();
    files.set(UV5R_PATH, UV5R_JSON);
    savedFiles.length = 0;
    failWrites = undefined;
    menus = [];
    for (const mock of [dialogOpen, dialogSave, confirmDialog, toastAdd, routerPush]) {
      mock.mockReset();
    }
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('onMounted', onMounted);
    vi.stubGlobal('onBeforeUnmount', onBeforeUnmount);
    vi.stubGlobal('useState', useStateStub());
    vi.stubGlobal('useDriverDraft', useDriverDraft);
    vi.stubGlobal('useToast', () => ({ add: toastAdd }));
    vi.stubGlobal('useRouter', () => ({ push: routerPush }));
    vi.stubGlobal('useConfirmDialog', () => ({ confirmDialog }));
    vi.stubGlobal('useDriverEditorActions', () => ({ register: vi.fn(), clear: vi.fn() }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([
        {
          ...JSON.parse(compileDriverDraft(exampleDriverDraft()).json),
          id: { manufacturer: 'Kenwood', model: 'tm-d710a', name: 'TM-D710A' },
        },
      ]),
    }));
    vi.stubGlobal('useDeveloperPanels', () => ({ panels: ref({ radioDebug: true, driverDevelopment: true }) }));
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.unstubAllGlobals();
  });

  async function mountEditor(stored?: { draft: DriverDraft; document: DriverDocumentState }) {
    if (stored) {
      writeStoredDriverEditor(stored);
    }

    wrapper = mount(DriverEditor, {
      global: {
        stubs: {
          AppPage: {
            template:
              '<div><slot name="subtitle" /><slot name="primary" :compact="false" /><slot name="secondary" :compact="false" /></div>',
          },
          DriverDocumentStatus,
          ContentToolbar: true,
          UTabs: true,
          UAlert: true,
          USplitter: true,
          DriverSetupForm: true,
          DriverProtocolEditor: true,
          UBadge: { props: ['label'], template: '<span>{{ label }}</span>' },
          UButton: {
            props: ['label'],
            emits: ['click'],
            template: '<button type="button" @click="$emit(\'click\')">{{ label }}</button>',
          },
          UDropdownMenu: defineComponent({
            props: ['items'],
            setup(props, { slots }) {
              menus.push(props.items as MenuEntry[][]);
              return () => h('div', slots.default?.());
            },
          }),
        },
      },
    });
    await flushPromises();
    return wrapper;
  }

  function menuItem(label: string): MenuEntry {
    const entries = menus.flat(2).flatMap((entry) => [entry, ...(entry.children ?? [])]);
    const item = entries.find((entry) => entry.label === label);
    expect(item, label).toBeDefined();
    return item!;
  }

  async function select(label: string): Promise<void> {
    await menuItem(label).onSelect?.();
    await flushPromises();
  }

  async function clickSave(): Promise<void> {
    await wrapper!.find('[data-test="driver-save"]').trigger('click');
    await flushPromises();
  }

  function editor() {
    return useDriverDraft();
  }

  function linkedToUv5r(): { draft: DriverDraft; document: DriverDocumentState } {
    return {
      draft: uv5rDraft(),
      document: { origin: 'file', filePath: UV5R_PATH, fileName: 'uv5r.json', savedSnapshot: UV5R_JSON },
    };
  }

  function makeDirty(): void {
    editor().patch({ description: 'edited' });
  }

  function text(): string {
    return wrapper!.text();
  }

  function toastTitles(): string[] {
    return toastAdd.mock.calls.map(([toast]) => (toast as { title: string }).title);
  }

  describe('open', () => {
    it('opens a driver file straight away when clean and links it', async () => {
      await mountEditor();
      dialogOpen.mockResolvedValue(UV5R_PATH);

      await select('Driver file…');

      expect(confirmDialog).not.toHaveBeenCalled();
      expect(editor().document.value).toMatchObject({ origin: 'file', filePath: UV5R_PATH, fileName: 'uv5r.json' });
      expect(editor().isDirty()).toBe(false);
      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Opened Baofeng UV-5R from uv5r.json',
          description: 'Editing a copy in the editor. The installed drivers are unchanged.',
        }),
      );
      expect(text()).toContain('UV-5R');
      expect(text()).toContain('v0.1.0 · File uv5r.json');
      expect(text()).toContain('Saved to file');
    });

    it('asks before replacing unsaved changes, focusing Cancel, and Cancel keeps the draft', async () => {
      await mountEditor(linkedToUv5r());
      makeDirty();
      files.set('/drivers/other.json', compileDriverDraft(exampleDriverDraft()).json);
      dialogOpen.mockResolvedValue('/drivers/other.json');
      confirmDialog.mockResolvedValue('cancel');

      await select('Driver file…');

      expect(confirmDialog).toHaveBeenCalledWith({
        title: 'Save changes before opening another driver?',
        description: 'UV-5R has unsaved changes. Opening other.json replaces what is in the editor.',
        actions: [{ id: 'discard', label: 'Discard changes and open', color: 'error' }],
        initialFocus: 'cancel',
      });
      expect(editor().draft.value.description).toBe('edited');
      expect(editor().document.value.filePath).toBe(UV5R_PATH);
      expect(text()).toContain('Unsaved changes');
    });

    it('replaces the draft after Discard changes and open', async () => {
      await mountEditor(linkedToUv5r());
      makeDirty();
      confirmDialog.mockResolvedValue('discard');

      await select('New blank driver');

      expect(confirmDialog).toHaveBeenCalledOnce();
      expect(editor().document.value).toEqual({
        origin: 'new',
        savedSnapshot: compileDriverDraft(createDriverDraft()).json,
      });
      expect(editor().isDirty()).toBe(false);
      expect(text()).toContain('No driver open');
      expect(toastAdd).not.toHaveBeenCalled();
    });

    it('opens an installed driver unlinked, with the menu label in the toast', async () => {
      await mountEditor();

      await select('Kenwood TM-D710A');

      expect(editor().document.value.origin).toBe('installed');
      expect(editor().document.value.filePath).toBeUndefined();
      expect(toastTitles()).toContain('Opened Kenwood TM-D710A');
      expect(text()).not.toContain('Saved to file');
    });

    it('shows the invalid JSON dialog without asking about or touching unsaved changes', async () => {
      await mountEditor(linkedToUv5r());
      makeDirty();
      files.set('/drivers/broken.json', '{ "id": ');
      dialogOpen.mockResolvedValue('/drivers/broken.json');
      confirmDialog.mockResolvedValue('cancel');

      await select('Driver file…');

      expect(confirmDialog).toHaveBeenCalledOnce();
      const options = confirmDialog.mock.calls[0]![0];
      expect(options).toMatchObject({
        title: "Can't open this driver file",
        detail: { name: 'broken.json', meta: '/drivers/broken.json' },
        cancelLabel: 'Close',
        actions: [{ id: 'choose', label: 'Choose another file…', color: 'primary' }],
        initialFocus: 'choose',
      });
      expect(options.error.title).toBe('The file is not valid JSON');
      expect(options.error.message).toMatch(/\n\nNothing in the editor was changed\.$/);
      expect(editor().draft.value.description).toBe('edited');
      expect(editor().document.value.filePath).toBe(UV5R_PATH);
    });

    it("shows importDriverModule's error for JSON that is not a driver, and Choose another file reopens the picker", async () => {
      await mountEditor();
      files.set('/drivers/notes.json', '[1, 2]');
      dialogOpen.mockResolvedValueOnce('/drivers/notes.json').mockResolvedValueOnce(null);
      confirmDialog.mockResolvedValue('choose');

      await select('Driver file…');

      expect(confirmDialog.mock.calls[0]![0].error).toEqual({
        title: expect.not.stringMatching(/valid JSON/),
        message: 'Nothing in the editor was changed.',
      });
      expect(dialogOpen).toHaveBeenCalledTimes(2);
      expect(editor().document.value.origin).toBe('new');
    });

    it('does nothing when the picker is cancelled', async () => {
      await mountEditor(linkedToUv5r());
      makeDirty();
      dialogOpen.mockResolvedValue(null);

      await select('Driver file…');

      expect(confirmDialog).not.toHaveBeenCalled();
      expect(toastAdd).not.toHaveBeenCalled();
      expect(editor().draft.value.description).toBe('edited');
    });
  });

  describe('save', () => {
    it('writes exactly the compiled JSON back to the linked file without a dialog', async () => {
      await mountEditor(linkedToUv5r());
      makeDirty();

      await clickSave();

      expect(dialogSave).not.toHaveBeenCalled();
      expect(savedFiles).toEqual([{ path: UV5R_PATH, contents: compileDriverDraft(editor().draft.value).json }]);
      expect(editor().isDirty()).toBe(false);
      expect(toastTitles()).toEqual(['Saved uv5r.json']);
      expect(text()).toContain('Saved to file');
    });

    it('asks where to save the first time, then links the file', async () => {
      await mountEditor();
      await select('New from example');
      dialogSave.mockResolvedValue('/drivers/example.json');

      await clickSave();

      expect(dialogSave).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: 'example-radio.json' }));
      expect(savedFiles).toEqual([
        { path: '/drivers/example.json', contents: compileDriverDraft(exampleDriverDraft()).json },
      ]);
      expect(editor().document.value).toMatchObject({ origin: 'file', filePath: '/drivers/example.json' });
    });

    it('Save a copy as always asks and links the copy', async () => {
      await mountEditor(linkedToUv5r());
      dialogSave.mockResolvedValue('/copies/uv5r-copy.json');

      await select('Save a copy as…');

      expect(dialogSave).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: 'uv5r.json' }));
      expect(savedFiles.map((file) => file.path)).toEqual(['/copies/uv5r-copy.json']);
      expect(editor().document.value.fileName).toBe('uv5r-copy.json');
    });

    it('shows File not found for a missing linked file, and Save asks where to save', async () => {
      files.delete(UV5R_PATH);
      await mountEditor(linkedToUv5r());

      expect(text()).toContain('v0.1.0 · File uv5r.json · File not found');
      expect(text()).not.toContain('Saved to file');

      dialogSave.mockResolvedValue('/drivers/restored.json');
      await clickSave();

      expect(dialogSave).toHaveBeenCalledOnce();
      expect(savedFiles.map((file) => file.path)).toEqual(['/drivers/restored.json']);
      expect(text()).not.toContain('File not found');
    });

    it('asks where to save when the linked file was deleted after opening', async () => {
      await mountEditor(linkedToUv5r());
      files.delete(UV5R_PATH);
      dialogSave.mockResolvedValue(null);

      await clickSave();

      expect(dialogSave).toHaveBeenCalledOnce();
      expect(savedFiles).toEqual([]);
      expect(text()).toContain('File not found');
    });

    it('keeps the draft dirty and the link when the write fails', async () => {
      await mountEditor(linkedToUv5r());
      makeDirty();
      failWrites = new Error('The file is read-only');

      await clickSave();

      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Save failed', description: 'The file is read-only', color: 'error' }),
      );
      expect(editor().isDirty()).toBe(true);
      expect(editor().document.value.filePath).toBe(UV5R_PATH);
    });

    it('saves with compile errors and says so', async () => {
      const draft = { ...uv5rDraft(), model: '' };
      expect(compileDriverDraft(draft).errorCount).toBeGreaterThan(0);
      await mountEditor({ ...linkedToUv5r(), draft });

      await clickSave();

      expect(savedFiles).toHaveLength(1);
      expect(toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Saved with errors still to fix', description: 'uv5r.json' }),
      );
    });

    it('downloads in the browser, marks clean, and downloads again on the next Save', async () => {
      delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
      const written: string[] = [];
      const showSaveFilePicker = vi.fn(async () => ({
        name: 'uv5r.json',
        createWritable: async () => ({ write: async (data: string) => written.push(data), close: async () => {} }),
      }));
      vi.stubGlobal('showSaveFilePicker', showSaveFilePicker);
      await mountEditor({ draft: uv5rDraft(), document: { origin: 'stored', savedSnapshot: UV5R_JSON } });
      makeDirty();

      await clickSave();

      expect(written).toEqual([compileDriverDraft(editor().draft.value).json]);
      expect(editor().isDirty()).toBe(false);
      expect(editor().document.value).toMatchObject({ fileName: 'uv5r.json', filePath: undefined });

      await clickSave();
      expect(showSaveFilePicker).toHaveBeenCalledTimes(2);
    });

    it('runs one save per ⌘S in the browser and none while a dialog is open', async () => {
      delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
      const showSaveFilePicker = vi.fn(async () => ({
        name: 'uv5r.json',
        createWritable: async () => ({ write: async () => {}, close: async () => {} }),
      }));
      vi.stubGlobal('showSaveFilePicker', showSaveFilePicker);
      await mountEditor();

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', metaKey: true }));
      await flushPromises();
      expect(showSaveFilePicker).toHaveBeenCalledOnce();

      const dialog = window.document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('data-state', 'open');
      window.document.body.append(dialog);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', metaKey: true }));
      await flushPromises();
      dialog.remove();
      expect(showSaveFilePicker).toHaveBeenCalledOnce();
    });
  });

  it('More → Show in Preferences → Drivers opens the drivers section', async () => {
    await mountEditor();
    await select('Show in Preferences → Drivers');
    expect(routerPush).toHaveBeenCalledWith('/preferences?section=drivers');
  });
});
