// @vitest-environment happy-dom
import { computed, defineComponent, nextTick, onMounted, ref, unref, type Ref } from 'vue';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { importExportShortcut } from '../../app/importExport/registry';
import { IMPORT_EXPORT_IDS } from '../../app/importExport/ids';

const defineShortcuts = vi.fn();
let tauriRuntime = true;

vi.mock('../../app/utils/radio-memory-file-io.ts', () => ({
  isTauriRuntime: () => tauriRuntime,
}));

vi.stubGlobal('computed', computed);
vi.stubGlobal('ref', ref);
vi.stubGlobal('onMounted', onMounted);
vi.stubGlobal('defineShortcuts', defineShortcuts);
vi.stubGlobal('useRoute', () => ({ path: '/' }));
vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
vi.stubGlobal('useRadio', () => ({ memoryFilePath: ref(undefined) }));
vi.stubGlobal('useDeveloperPanels', () => ({
  panels: ref({ driverDevelopment: false, snifferTab: false, radioDebug: false }),
}));
vi.stubGlobal('useSnifferLocalCaptureState', () => ({ capturing: ref(false) }));

const stub = defineComponent({ template: '<div />' });

const openKey = importExportShortcut(IMPORT_EXPORT_IDS.openMemory);
const saveKey = importExportShortcut(IMPORT_EXPORT_IDS.saveMemory);
const saveAsKey = importExportShortcut(IMPORT_EXPORT_IDS.saveMemoryAs);

function registeredShortcuts(): Record<string, unknown> {
  const config = defineShortcuts.mock.calls.at(-1)?.[0] as Ref<Record<string, unknown>> | Record<string, unknown> | undefined;
  return (unref(config) ?? config ?? {}) as Record<string, unknown>;
}

describe('AppHeader memory shortcuts', () => {
  beforeEach(() => {
    defineShortcuts.mockClear();
    tauriRuntime = true;
    vi.resetModules();
  });

  it('does not register memory file shortcuts in the Tauri runtime', async () => {
    const AppHeader = (await import('../../app/components/AppHeader.vue')).default;

    mount(AppHeader, {
      global: {
        stubs: {
          UButton: stub,
          UBadge: stub,
          UTooltip: stub,
          UTabs: stub,
        },
      },
    });
    await nextTick();

    const shortcuts = registeredShortcuts();
    expect(shortcuts[openKey]).toBeUndefined();
    expect(shortcuts[saveKey]).toBeUndefined();
    expect(shortcuts[saveAsKey]).toBeUndefined();
  });

  it('registers memory file shortcuts in the browser runtime', async () => {
    tauriRuntime = false;
    const AppHeader = (await import('../../app/components/AppHeader.vue')).default;

    mount(AppHeader, {
      global: {
        stubs: {
          UButton: stub,
          UBadge: stub,
          UTooltip: stub,
          UTabs: stub,
        },
      },
    });
    await nextTick();

    const shortcuts = registeredShortcuts();
    expect(shortcuts[openKey]).toBeDefined();
    expect(shortcuts[saveKey]).toBeDefined();
    expect(shortcuts[saveAsKey]).toBeDefined();
  });
});
