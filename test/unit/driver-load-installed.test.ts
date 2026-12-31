// @vitest-environment happy-dom
import { computed, defineComponent, h, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { hydrateRadioConfig } from '@springfield/ham-radio-registry';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DriverEditor from '../../app/components/driver/DriverEditor.vue';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { coerceDriverDraft, createDriverDraft, type DriverDraft } from '../../app/utils/driver-draft.ts';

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

const runtimeResolved = {
  ...hydrateRadioConfig(structuredClone(rawInstalled), {
    '../schemas/settings.json': { type: 'object', properties: {} },
    '../schemas/channel.json': { type: 'object', properties: { name: { type: 'string' } } },
    '../memory-map.json': { version: '1.0.0', description: 'Synthetic map' },
  }),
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
  ...hydrateRadioConfig(structuredClone(rawPackSecond), {
    '../schemas/settings.json': { type: 'object', properties: {} },
    '../schemas/channel.json': { type: 'object', properties: { name: { type: 'string' } } },
    '../memory-map.json': { version: '1.0.0', description: 'Synthetic map' },
  }),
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

  throw new Error(`unexpected ${command} ${JSON.stringify(args)}`);
});

vi.mock('@tauri-apps/api/core', () => ({ invoke: (command: string, args: Record<string, unknown>) => invoke(command, args) }));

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

describe('DriverEditor Load installed', () => {
  const draft = ref<DriverDraft>(createDriverDraft());
  const replaceDraft = vi.fn((next: DriverDraft) => {
    draft.value = next;
  });

  beforeEach(() => {
    draft.value = createDriverDraft();
    replaceDraft.mockClear();
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    vi.stubGlobal('confirm', vi.fn(() => Promise.resolve(true)));
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', (value: unknown) => ref(value));
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
    vi.stubGlobal('useDriverDraft', () => ({
      draft,
      compiled: computed(() => compileDriverDraft(draft.value)),
      section: ref('setup'),
      replaceDraft,
    }));
    vi.stubGlobal('useRadio', () => ({ configurations: ref([runtimeResolved, packSecondResolved]) }));
    vi.stubGlobal('useDeveloperPanels', () => ({ panels: ref({ radioDebug: true, driverDevelopment: true }) }));
    vi.stubGlobal('useState', (_key: string, init?: () => unknown) => ref(typeof init === 'function' ? init() : false));
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.unstubAllGlobals();
  });

  async function loadInstalled(modelId = 'test-installed'): Promise<DriverDraft> {
    const wrapper = mount(DriverEditor, {
      global: {
        stubs: {
          AppPage: { template: '<div><slot name="secondary" /><slot /></div>' },
          ContentToolbar: { template: '<div><slot /></div>' },
          UTabs: true,
          UAlert: true,
          USplitter: true,
          UButton: true,
          UDropdownMenu: true,
          DriverSetupForm: true,
          DriverChannelSchemaForm: true,
          DriverMemoryMapForm: true,
          DriverDebugForm: true,
          DriverInspector: true,
          DriverPaneHandle: true,
          DriverProtocolEditor: true,
          USelectMenu: defineComponent({
            emits: ['update:modelValue'],
            setup(_props, { emit }) {
              return () =>
                h('button', {
                  type: 'button',
                  'data-test': 'load-installed',
                  onClick: () => emit('update:modelValue', modelId),
                });
            },
          }),
        },
      },
    });

    await wrapper.find('[data-test="load-installed"]').trigger('click');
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
});
