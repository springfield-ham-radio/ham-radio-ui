// @vitest-environment happy-dom
import { nextTick, reactive, ref, watch, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFileMenuMode } from '../../app/composables/useFileMenuMode.ts';
import { fileMenuModeForPath } from '../../app/utils/file-menu-mode.ts';

const invoke = vi.fn(async () => undefined);
const listeners = new Map<string, () => void>();
const runImportExport = vi.fn();

vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...args) }));
vi.mock('@tauri-apps/api/event', () => ({
  listen: async (name: string, handler: () => void) => {
    listeners.set(name, handler);
  },
}));
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ label: 'main' }) }));
vi.mock('../../app/importExport/registry.ts', () => ({ runImportExport: (id: string) => runImportExport(id) }));

describe('file menu mode', () => {
  let route = reactive({ path: '/' });
  let states: Map<string, Ref<unknown>>;

  beforeEach(() => {
    vi.resetModules();
    invoke.mockReset();
    invoke.mockImplementation(async () => undefined);
    runImportExport.mockClear();
    listeners.clear();
    route = reactive({ path: '/' });
    states = new Map();
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    vi.stubGlobal('defineNuxtPlugin', (setup: () => void) => setup);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('useRoute', () => route);
    vi.stubGlobal('useState', (key: string, init: () => unknown) => {
      if (!states.has(key)) {
        states.set(key, ref(init()));
      }
      return states.get(key);
    });
    vi.stubGlobal('useFileMenuMode', useFileMenuMode);
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.unstubAllGlobals();
  });

  async function startModePlugin(): Promise<void> {
    const expectedMode = fileMenuModeForPath(route.path);
    const { default: plugin } = await import('../../app/plugins/file-menu-mode.client.ts');
    (plugin as unknown as () => void)();
    await vi.waitFor(() => expect(states.get('file-menu-mode')!.value).toBe(expectedMode));
  }

  const modesSent = () =>
    invoke.mock.calls
      .filter(([command]) => command === 'set_open_memory_menu_label')
      .map(([, args]) => (args as { mode: string }).mode);

  it('sends a mode, never a label, and restores memory on start even when opened on /driver', async () => {
    route.path = '/driver';
    await startModePlugin();

    await vi.waitFor(() => expect(modesSent()).toEqual(['memory', 'driver']));
    expect(states.get('file-menu-mode')!.value).toBe('driver');
  });

  it('ends on the route mode when the startup memory invoke finishes slowly', async () => {
    const completed: string[] = [];
    invoke.mockImplementation(async (_command, args) => {
      const mode = (args as { mode: string }).mode;
      if (mode === 'memory') {
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      completed.push(mode);
    });
    route.path = '/driver';
    await startModePlugin();

    await vi.waitFor(() => expect(completed).toEqual(['memory', 'driver']));
    expect(completed.at(-1)).toBe('driver');
  });

  it('restores memory mode when leaving /driver', async () => {
    await startModePlugin();
    route.path = '/driver';
    await vi.waitFor(() => expect(states.get('file-menu-mode')!.value).toBe('driver'));
    route.path = '/preferences';
    await vi.waitFor(() => expect(states.get('file-menu-mode')!.value).toBe('memory'));
    expect(modesSent()).toEqual(['memory', 'driver', 'memory']);
  });

  it('logs invoke failures instead of swallowing them', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    invoke.mockRejectedValue(new Error('menu missing'));
    const { applyFileMenuLabel } = await import('../../app/utils/file-menu-mode.ts');

    await applyFileMenuLabel('driver');

    expect(error).toHaveBeenCalledWith('Failed to set File menu label', expect.any(Error));
    error.mockRestore();
  });

  describe('File menu routing', () => {
    const save = vi.fn();
    const openDriverFile = vi.fn();

    async function startMenuPlugin(): Promise<void> {
      save.mockClear();
      openDriverFile.mockClear();
      vi.stubGlobal('useRouter', () => ({ currentRoute: ref(route), push: vi.fn() }));
      vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
      vi.stubGlobal('useChannelPrint', () => ({ requestPrintFromMenu: vi.fn() }));
      vi.stubGlobal('useAppUpdater', () => ({ checkForUpdate: vi.fn() }));
      vi.stubGlobal('useDriverEditorActions', () => ({
        registered: ref({ save, saveCopyAs: vi.fn(), openDriverFile }),
      }));
      const { default: plugin } = await import('../../app/plugins/tauri-menu.client.ts');
      (plugin as unknown as () => void)();
      await vi.waitFor(() => expect(listeners.has('save-memory')).toBe(true));
    }

    it('follows the mode, not the route', async () => {
      await startMenuPlugin();
      const mode = states.get('file-menu-mode')!;

      route.path = '/driver';
      mode.value = 'memory';
      listeners.get('save-memory')!();
      expect(save).not.toHaveBeenCalled();
      expect(runImportExport).toHaveBeenCalledOnce();

      route.path = '/';
      mode.value = 'driver';
      listeners.get('save-memory')!();
      listeners.get('open-memory')!();
      expect(save).toHaveBeenCalledOnce();
      expect(openDriverFile).toHaveBeenCalledOnce();
      expect(runImportExport).toHaveBeenCalledOnce();
    });
  });
});