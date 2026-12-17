// @vitest-environment happy-dom
import { ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toastAdd = vi.fn();
const stateStore = new Map<string, ReturnType<typeof ref>>();

vi.mock('../../app/utils/app-version.ts', () => ({
  IS_RELEASE_BUILD: false,
}));

vi.mock('../../app/utils/radio-memory-file-io.ts', () => ({
  isTauriRuntime: () => true,
}));

vi.stubGlobal('ref', ref);
vi.stubGlobal('useToast', () => ({ add: toastAdd }));
vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) {
    stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
  }

  return stateStore.get(key)!;
});

describe('useAppUpdater', () => {
  beforeEach(() => {
    stateStore.clear();
    toastAdd.mockClear();
    vi.resetModules();
  });

  it('should tell manual check requests that updates are off in local builds', async () => {
    const { useAppUpdater } = await import('../../app/composables/useAppUpdater.ts');
    const { checkForUpdate } = useAppUpdater();

    await checkForUpdate('manual');

    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Updates are off in local builds.',
      }),
    );
  });
});
