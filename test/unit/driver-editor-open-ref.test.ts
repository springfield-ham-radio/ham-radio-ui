// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DriverEditor from '../../app/components/driver/DriverEditor.vue';
import { useDriverDraft } from '../../app/composables/useDriverDraft.ts';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { createMemoryMapDraft } from '../../app/utils/driver-draft.ts';

const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/baofeng');
const rawConfig = JSON.parse(readFileSync(join(fixtureRoot, 'baofeng-dm32uv.json'), 'utf8'));
const memoryMapDocument = JSON.parse(readFileSync(join(fixtureRoot, 'dm32uv-channels.json'), 'utf8'));

const files = new Map<string, string>();
const loadedPaths: string[] = [];
const dialogOpen = vi.fn();

const configPath = '/radio-module-baofeng/configs/baofeng-dm32uv.json';
const memoryMapRef = '../src/shared/memory-maps/dm32uv-channels.json';
const memoryMapPath = '/radio-module-baofeng/src/shared/memory-maps/dm32uv-channels.json';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (command: string, args: { path: string }) => {
    if (command === 'load_text_file') {
      loadedPaths.push(args.path);
      const text = files.get(args.path);

      if (text === undefined) {
        throw new Error('No such file or directory');
      }

      return text;
    }

    throw new Error(`unexpected ${command}`);
  },
}));

vi.mock('../../app/utils/radio-catalog-db.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/utils/radio-catalog-db.ts')>();
  return { ...actual, getRadioCatalogRecord: async () => undefined };
});

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: () => dialogOpen(),
  save: vi.fn(),
}));

function useStateStub(): (key: string, init?: () => unknown) => Ref<unknown> {
  const states = new Map<string, Ref<unknown>>();
  return (key, init) => {
    if (!states.has(key)) {
      states.set(key, ref(init?.()));
    }
    return states.get(key)!;
  };
}

type MenuEntry = { label?: string; onSelect?: () => unknown; children?: MenuEntry[] };

describe('DriverEditor open driver file with sibling $ref', () => {
  let menus: MenuEntry[][][];

  beforeEach(() => {
    localStorage.clear();
    files.clear();
    loadedPaths.length = 0;
    files.set(configPath, JSON.stringify(rawConfig));
    files.set(memoryMapPath, JSON.stringify(memoryMapDocument));
    dialogOpen.mockReset();
    dialogOpen.mockResolvedValue(configPath);
    menus = [];
    const confirmDialog = vi.fn();
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('onMounted', onMounted);
    vi.stubGlobal('onBeforeUnmount', onBeforeUnmount);
    vi.stubGlobal('useState', useStateStub());
    vi.stubGlobal('useDriverDraft', useDriverDraft);
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
    vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
    vi.stubGlobal('useConfirmDialog', () => ({ confirmDialog }));
    vi.stubGlobal('useDriverEditorActions', () => ({ register: vi.fn(), clear: vi.fn() }));
    vi.stubGlobal('useRadio', () => ({ configurations: ref([]) }));
    vi.stubGlobal('useDeveloperPanels', () => ({ panels: ref({ radioDebug: true, driverDevelopment: true }) }));
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.unstubAllGlobals();
  });

  it('hydrates a linked memory map, goes dirty on edit, and saves it inline with one notice', async () => {
    mount(DriverEditor, {
      global: {
        stubs: {
          AppPage: { template: '<div><slot name="secondary" /></div>' },
          DriverDocumentStatus: true,
          ContentToolbar: true,
          UTabs: true,
          UAlert: true,
          USplitter: true,
          DriverSetupForm: true,
          DriverProtocolEditor: true,
          UButton: true,
          UBadge: true,
          UDropdownMenu: defineComponent({
            props: ['items'],
            setup(props) {
              menus.push(props.items as MenuEntry[][]);
              return () => h('div');
            },
          }),
        },
      },
    });
    await flushPromises();

    const entries = menus.flat(2).flatMap((entry) => [entry, ...(entry.children ?? [])]);
    const openFile = entries.find((entry) => entry.label === 'Driver file…');
    expect(openFile).toBeDefined();
    await openFile!.onSelect?.();
    await flushPromises();

    expect(loadedPaths).toContain(memoryMapPath);

    const { draft, isDirty } = useDriverDraft();
    const linkedDescription = memoryMapDocument.description as string;

    expect(draft.value.memoryMap.description).toBe(linkedDescription);
    expect(draft.value.memoryMap.description).not.toBe(createMemoryMapDraft().description);
    expect(draft.value.sourceRefs?.memoryMap).toBeDefined();

    draft.value = {
      ...draft.value,
      memoryMap: { ...draft.value.memoryMap, description: 'Edited map' },
    };
    expect(isDirty()).toBe(true);

    const compiled = compileDriverDraft(draft.value);
    const output = JSON.parse(compiled.json) as { memoryMap: { description: string } };

    expect(output.memoryMap.description).toBe('Edited map');
    expect(compiled.notices).toEqual([
      `Memory map was edited, so it's saved inline instead of linking ${memoryMapRef}.`,
    ]);
  });
});