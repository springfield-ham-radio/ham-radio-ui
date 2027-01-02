// @vitest-environment happy-dom
import { computed, defineComponent, h, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { hydrateRadioConfig } from '@springfield/ham-radio-registry';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DriverEditor from '../../app/components/driver/DriverEditor.vue';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import {
  coerceDriverDraft,
  createChannelSchemaDraft,
  createDriverDraft,
  createMemoryMapDraft,
  type DriverDraft,
} from '../../app/utils/driver-draft.ts';

const installPath = '/data/radio-modules/test-installed/1.20.0';
const configPath = `${installPath}/configs/test-installed.json`;

const rawInstalled = {
  $schema: 'https://example.test/radio-config-v1.json',
  id: { manufacturer: 'Example', model: 'test-installed', name: 'Test Installed' },
  version: '1.20.0',
  description: 'Synthetic installed module',
  metadata: {
    homepage: 'https://example.test/modules/test-installed',
    repository: 'https://example.test/git/test-installed.git',
  },
  capabilities: {
    memoryRead: true,
    memoryWrite: true,
    channelProgramming: true,
    settingsProgramming: false,
  },
  settingsSchema: {
    model: 'test-installed',
    settingsSchema: { $ref: '../schemas/settings.json' },
    channelSchema: { $ref: '../schemas/channel.json' },
  },
  memoryConfig: {
    chunkSize: 16,
    addressSize: 2,
    addressEndianness: 'big',
    segments: { main: { startAddress: 0, endAddress: 255 } },
  },
  serialConfig: { baudRate: 9600, dataBits: 8, stopBits: 1, parity: 'none' },
  readMemory: [
    { send: ['0x50'], expect: ['0x06'] },
    { read: { segments: ['main'], send: ['R', '$address', '$length'], expect: ['W', '$address', '$length', '$data'] } },
  ],
  writeMemory: [{ send: ['0x50'], expect: ['0x06'] }],
  memoryMap: { $ref: '../memory-map.json' },
};

const settingsDocument = { type: 'object', properties: { squelch: { type: 'integer' } } };
const channelDocument = {
  type: 'object',
  properties: {
    name: { type: 'string', maxLength: 9, pattern: '^[ -~]*$' },
    receiveFrequency: { type: 'integer', minimum: 144000000, maximum: 148000000 },
    transmitFrequency: { type: 'integer', minimum: 144000000, maximum: 148000000 },
    power: { type: 'string', enum: ['high', '', 'low'] },
  },
  required: ['receiveFrequency', 'transmitFrequency', 'name'],
};
const memoryMapDocument = {
  version: '1.0.0',
  description: 'Synthetic map',
  structs: [
    {
      id: 'channels',
      seek: '0x0e0a',
      count: 4,
      stride: 4,
      fields: [
        { id: 'freq', type: 'u16', ui: { group: 'channel', label: 'Frequency' } },
        {
          id: 'duplex',
          type: 'u8',
          value: { kind: 'enum', values: ['', '+', '-', '', 'split'] },
          ui: { group: 'channel', label: 'Duplex' },
        },
        { id: 'ctone', type: 'u8', ui: { group: 'channel', label: 'Tone' } },
      ],
    },
    {
      id: 'settings',
      seek: '0x0b1c',
      fields: [
        { id: 'pwdon', type: 'u8', value: { kind: 'boolean' }, ui: { group: 'channel', label: 'Password enabled', widget: 'switch' } },
      ],
    },
  ],
  channelBindings: {
    records: 'channels',
    receiveFrequency: 'freq',
    transmitFrequency: 'freq',
    receiveTone: 'ctone',
    transmitTone: 'ctone',
  },
};

const refDocuments = {
  '../schemas/settings.json': settingsDocument,
  '../schemas/channel.json': channelDocument,
  '../memory-map.json': memoryMapDocument,
};

const runtimeResolved = {
  ...hydrateRadioConfig(structuredClone(rawInstalled), refDocuments),
  metadata: { moduleId: 'test-installed', moduleVersion: '1.20.0', pluginPath: installPath },
};

const packInstallPath = '/data/radio-modules/test-pack/2.0.0';
const packFirstPath = `${packInstallPath}/configs/a-pack-first.json`;
const packSecondPath = `${packInstallPath}/configs/b-pack-second.json`;

function packConfig(model: string) {
  return {
    ...structuredClone(rawInstalled),
    id: { manufacturer: 'Example', model, name: model },
    settingsSchema: { ...structuredClone(rawInstalled.settingsSchema), model },
  };
}

const rawPackFirst = packConfig('pack-first');
const rawPackSecond = packConfig('pack-second');

const packSecondResolved = {
  ...hydrateRadioConfig(structuredClone(rawPackSecond), refDocuments),
  metadata: { moduleId: 'test-pack', moduleVersion: '2.0.0', pluginPath: packInstallPath },
};

const catalog: Record<string, { sourcePath: string; version: string; config: unknown }> = {
  'test-installed': { sourcePath: installPath, version: '1.20.0', config: runtimeResolved },
  'pack-second': { sourcePath: packInstallPath, version: '2.0.0', config: packSecondResolved },
};

const moduleConfigs: Record<string, string[]> = {
  'test-installed/1.20.0': [configPath],
  'test-pack/2.0.0': [packFirstPath, packSecondPath],
};

const files: Record<string, unknown> = {
  [configPath]: rawInstalled,
  [packFirstPath]: rawPackFirst,
  [packSecondPath]: rawPackSecond,
};

const getRadioCatalogRecord = vi.fn(async (modelId: string) => {
  const entry = catalog[modelId];
  return entry ? { modelId, source: 'installed', ...entry } : undefined;
});

const invoke = vi.fn(async (command: string, args: Record<string, unknown>) => {
  if (command === 'list_installed_radio_module_configs') {
    return moduleConfigs[`${String(args.moduleId)}/${String(args.version)}`] ?? [];
  }

  if (command === 'load_text_file' && typeof args.path === 'string' && args.path in files) {
    return JSON.stringify(files[args.path], null, 2);
  }

  if (command === 'save_text_file') {
    return undefined;
  }

  throw new Error(`unexpected ${command} ${JSON.stringify(args)}`);
});

vi.mock('@tauri-apps/api/core', () => ({ invoke: (command: string, args: Record<string, unknown>) => invoke(command, args) }));

vi.mock('@tauri-apps/plugin-dialog', () => ({ save: async () => '/drivers/test-installed.json' }));

vi.mock('../../app/utils/radio-catalog-db.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getRadioCatalogRecord: (modelId: string) => getRadioCatalogRecord(modelId),
}));

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }

  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, sortKeys(record[key])]),
    );
  }

  return value;
}

type MenuEntry = { label?: string; onSelect?: () => unknown; children?: MenuEntry[] };

let capturedMenus: MenuEntry[][][] = [];

describe('DriverEditor Load installed', () => {
  const draft = ref<DriverDraft>(createDriverDraft());
  const document = ref({ origin: 'new' as const, savedSnapshot: compileDriverDraft(createDriverDraft()).json });
  const replaceDraft = vi.fn((next: DriverDraft) => {
    draft.value = next;
  });

  const toastAdd = vi.fn();

  beforeEach(() => {
    draft.value = createDriverDraft();
    document.value = { origin: 'new', savedSnapshot: compileDriverDraft(createDriverDraft()).json };
    capturedMenus = [];
    replaceDraft.mockClear();
    toastAdd.mockClear();
    invoke.mockClear();
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', (value: unknown) => ref(value));
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onMounted', (fn: () => void) => fn());
    vi.stubGlobal('onBeforeUnmount', vi.fn());
    vi.stubGlobal('useToast', () => ({ add: toastAdd }));
    vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
    vi.stubGlobal('useConfirmDialog', () => ({ confirmDialog: vi.fn(async () => 'discard') }));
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
      isDirty: () => false,
      patch: vi.fn(),
    }));
    vi.stubGlobal('useRadio', () => ({ configurations: ref([runtimeResolved, packSecondResolved]) }));
    vi.stubGlobal('useDeveloperPanels', () => ({ panels: ref({ radioDebug: true, driverDevelopment: true }) }));
    vi.stubGlobal('useState', (_key: string, init?: () => unknown) => ref(typeof init === 'function' ? init() : false));
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.unstubAllGlobals();
  });

  let wrapper: ReturnType<typeof mount>;

  async function loadInstalled(modelId = 'test-installed'): Promise<DriverDraft> {
    wrapper = mount(DriverEditor, {
      global: {
        stubs: {
          AppPage: { template: '<div><slot name="primary" /><slot name="secondary" /><slot /></div>' },
          DriverDocumentStatus: true,
          ContentToolbar: { template: '<div><slot /></div>' },
          UTabs: true,
          UAlert: true,
          USplitter: true,
          UButton: { emits: ['click'], template: '<button type="button" @click="$emit(\'click\')" />' },
          UBadge: true,
          UDropdownMenu: defineComponent({
            name: 'UDropdownMenu',
            props: ['items'],
            setup(props) {
              capturedMenus.push(props.items as MenuEntry[][]);
              return () => h('div');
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

    const label = modelId === 'pack-second' ? 'Example pack-second' : 'Example Test Installed';
    const entries = capturedMenus.flat(2).flatMap((entry) => entry.children ?? [entry]);
    await entries.find((entry) => entry.label === label)?.onSelect?.();
    await flushPromises();

    expect(replaceDraft).toHaveBeenCalledOnce();
    return coerceDriverDraft(JSON.parse(JSON.stringify({ version: 1, draft: replaceDraft.mock.calls[0]![0] })))!;
  }

  it('exports an unedited installed driver as the installed config file', async () => {
    const loaded = await loadInstalled();
    const output = JSON.parse(compileDriverDraft(loaded).json) as Record<string, unknown>;

    expect(sortKeys(output)).toEqual(sortKeys(rawInstalled));
  });

  it('changes only the edited field', async () => {
    const loaded = await loadInstalled();
    loaded.description = 'Edited description';

    const output = JSON.parse(compileDriverDraft(loaded).json) as Record<string, unknown>;

    expect(sortKeys(output)).toEqual(sortKeys({ ...rawInstalled, description: 'Edited description' }));
  });

  it('loads the matching config when a module ships several', async () => {
    const loaded = await loadInstalled('pack-second');
    const output = JSON.parse(compileDriverDraft(loaded).json) as Record<string, unknown>;

    expect(sortKeys(output)).toEqual(sortKeys(rawPackSecond));
  });

  function exportOf(draft: DriverDraft): { output: Record<string, unknown>; notices: string[] } {
    const compiled = compileDriverDraft(draft);
    return { output: JSON.parse(compiled.json) as Record<string, unknown>, notices: compiled.notices ?? [] };
  }

  it('shows the resolved channel schema and memory map, not the starter template', async () => {
    const loaded = await loadInstalled();

    expect(loaded.channelSchema).not.toEqual(createChannelSchemaDraft());
    expect(loaded.channelSchema.nameMaxLength).toBe('9');
    expect(loaded.channelSchema.receiveMaximum).toBe('148000000');
    expect(createMemoryMapDraft().groups.length).toBeGreaterThan(0);
    expect(loaded.memoryMap.description).toBe('Synthetic map');
    expect(loaded.memoryMap.groups).toEqual([]);
    expect(exportOf(loaded).notices).toEqual([]);
  });

  it('exports an edited referenced section inline and keeps the other $refs', async () => {
    const loaded = await loadInstalled();
    loaded.memoryMap = { ...loaded.memoryMap, description: 'Edited map' };

    const { output, notices } = exportOf(loaded);

    expect(sortKeys(output)).toEqual(
      sortKeys({ ...rawInstalled, memoryMap: { ...memoryMapDocument, description: 'Edited map' } }),
    );
    expect(notices).toEqual(["Memory map was edited, so it's saved inline instead of linking ../memory-map.json."]);
  });

  it('exports an edited channel schema inline with only the edited value changed', async () => {
    const loaded = await loadInstalled();
    loaded.channelSchema = { ...loaded.channelSchema, nameMaxLength: '12' };

    const { output, notices } = exportOf(loaded);
    const channelSchema = structuredClone(channelDocument);
    channelSchema.properties.name.maxLength = 12;

    expect(sortKeys(output)).toEqual(
      sortKeys({ ...rawInstalled, settingsSchema: { ...rawInstalled.settingsSchema, channelSchema } }),
    );
    expect(notices).toEqual([
      "Channel schema was edited, so it's saved inline instead of linking ../schemas/channel.json.",
    ]);
  });

  it('links the $ref again when an edit is undone', async () => {
    const loaded = await loadInstalled();
    loaded.memoryMap = { ...loaded.memoryMap, description: 'Edited map' };
    loaded.channelSchema = { ...loaded.channelSchema, nameMaxLength: '12' };
    loaded.memoryMap = { ...loaded.memoryMap, description: 'Synthetic map' };
    loaded.channelSchema = { ...loaded.channelSchema, nameMaxLength: '9' };

    const reloaded = coerceDriverDraft(JSON.parse(JSON.stringify({ version: 1, draft: loaded })))!;
    const { output, notices } = exportOf(reloaded);

    expect(sortKeys(output)).toEqual(sortKeys(rawInstalled));
    expect(notices).toEqual([]);
  });

  it('inlines only the edited memory-map label and keeps lossy details from the resolved copy', async () => {
    const loaded = await loadInstalled();
    const settings = loaded.memoryMap.structs.find((struct) => struct.structId === 'settings')!;
    loaded.memoryMap = {
      ...loaded.memoryMap,
      structs: loaded.memoryMap.structs.map((struct) =>
        struct === settings
          ? {
              ...struct,
              fields: struct.fields.map((field) =>
                field.fieldId === 'pwdon' ? { ...field, uiLabel: 'Password enabled test' } : field,
              ),
            }
          : struct,
      ),
    };

    const { output, notices } = exportOf(loaded);
    const memoryMap = structuredClone(memoryMapDocument);
    memoryMap.structs[1]!.fields[0]!.ui.label = 'Password enabled test';

    expect(output.memoryMap).toEqual(memoryMap);
    expect(notices).toEqual(["Memory map was edited, so it's saved inline instead of linking ../memory-map.json."]);
  });

  it('inlines only the edited channel-schema property', async () => {
    const loaded = await loadInstalled();
    loaded.channelSchema = { ...loaded.channelSchema, receiveMaximum: '146000000' };

    const { output } = exportOf(loaded);
    const channelSchema = structuredClone(channelDocument);
    channelSchema.properties.receiveFrequency.maximum = 146000000;

    expect((output.settingsSchema as Record<string, unknown>).channelSchema).toEqual(channelSchema);
  });

  it('Save after opening an installed driver writes the compiled JSON and shows the inline notice', async () => {
    await loadInstalled();
    draft.value = { ...draft.value, memoryMap: { ...draft.value.memoryMap, description: 'Edited map' } };

    await wrapper.find('[data-test="driver-save"]').trigger('click');
    await flushPromises();

    const saves = invoke.mock.calls.filter(([command]) => command === 'save_text_file');
    expect(saves).toEqual([
      ['save_text_file', { path: '/drivers/test-installed.json', contents: compileDriverDraft(draft.value).json }],
    ]);
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Memory map was edited, so it's saved inline instead of linking ../memory-map.json.",
      }),
    );
  });
});
