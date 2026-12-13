import { effectScope, ref, watch as vueWatch } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stateStore = new Map<string, ReturnType<typeof ref>>();

vi.mock('~/utils/aprs-serial', () => ({
  openAprsHostPort: vi.fn(),
}));

vi.mock('~/composables/useAprs', () => ({
  ingestAprsAx25Ui: vi.fn(),
}));

function stubUseState(): void {
  vi.stubGlobal('useState', <T>(key: string, init: () => T) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(init()));
    }

    return stateStore.get(key) as ReturnType<typeof ref<T>>;
  });
}

async function loadUseAprsHost() {
  vi.resetModules();
  stateStore.clear();
  stubUseState();
  vi.stubGlobal('useCatPortLock', () => ({
    lockedPorts: ref<string[]>([]),
    setHolderPorts: vi.fn(),
  }));
  vi.stubGlobal('useStationAntennas', () => ({
    store: ref({}),
  }));
  vi.stubGlobal('useSavedRadios', () => ({
    radioById: () => undefined,
    radios: ref([]),
  }));
  vi.stubGlobal('watch', vueWatch);
  vi.stubGlobal('onScopeDispose', vi.fn());

  const mod = await import('~/composables/useAprsHost');
  return mod.useAprsHost;
}

describe('useAprsHost session helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    stateStore.clear();
  });

  it('watchCard attaches to a host session without throwing', async () => {
    const useAprsHost = await loadUseAprsHost();
    const scope = effectScope();

    scope.run(() => {
      const host = useAprsHost();
      expect(() => host.watchCard('card-watch')).not.toThrow();
      expect(host.snapshots.value['card-watch']).toBeDefined();
    });

    scope.stop();
  });

  it('connect blocked path updates snapshot without throwing', async () => {
    const useAprsHost = await loadUseAprsHost();

    vi.stubGlobal('useCatPortLock', () => ({
      lockedPorts: ref(['/dev/ttyUSB0']),
      setHolderPorts: vi.fn(),
    }));

    const scope = effectScope();
    await scope.run(async () => {
      const host = useAprsHost();
      await expect(host.connect('card-blocked', '/dev/ttyUSB0', 9600)).resolves.toBeUndefined();
      expect(host.snapshots.value['card-blocked']).toBeDefined();
    });

    scope.stop();
  });
});
