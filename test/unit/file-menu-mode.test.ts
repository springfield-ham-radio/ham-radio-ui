// @vitest-environment happy-dom
import { nextTick, reactive, ref, watch, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFileMenuMode } from '../../app/composables/useFileMenuMode.ts';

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
  let added: Array<[string, EventListenerOrEventListenerObject]> = [];

  beforeEach(() => {
    vi.resetModules();
    invoke.mockClear();
    runImportExport.mockClear();
    listeners.clear();
    route = reactive({ path: '/' });
    states = new Map();
    added = [];
    const addEventListener = window.addEventListener.bind(window);
    vi.spyOn(window, 'addEventListener').mockImplementation((type, listener, options) => {
      added.push([type, listener]);
      addEventListener(type, listener, options);
    });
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
    vi.restoreAllMocks();
    for (const [type, listener] of added) {
      window.removeEventListener(type, listener);
    }
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.unstubAllGlobals();
  });

  async function startModePlugin(): Promise<void> {
    const { default: plugin } = await import('../../app/plugins/file-menu-mode.client.ts');
    (plugin as unknown as () => void)();
    await nextTick();
    await vi.waitFor(() => expect(invoke).toHaveBeenCalled());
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

  it('restores memory mode when leaving /driver and before a reload', async () => {
    await startModePlugin();
    route.path = '/driver';
    await nextTick();
    route.path = '/preferences';
    await nextTick();
    await vi.waitFor(() => expect(modesSent()).toEqual(['memory', 'memory', 'driver', 'memory']));
    expect(states.get('file-menu-mode')!.value).toBe('memory');

    route.path = '/driver';
    await nextTick();
    await vi.waitFor(() => expect(modesSent().at(-1)).toBe('driver'));
    window.dispatchEvent(new Event('beforeunload'));
    await vi.waitFor(() => expect(modesSent().at(-1)).toBe('memory'));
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
