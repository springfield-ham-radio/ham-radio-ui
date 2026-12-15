import { effectScope, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';

const flushAprsStationWrites = vi.fn();
const stateStore = new Map<string, ReturnType<typeof ref>>();

vi.mock('~/utils/aprs-station-persist', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/utils/aprs-station-persist')>();

  return {
    ...actual,
    flushAprsStationWrites: (...args: unknown[]) => flushAprsStationWrites(...args),
  };
});

vi.mock('~/utils/aprs-serial', () => ({
  openAprsReceivePort: vi.fn(),
}));

function stubUseState(): void {
  vi.stubGlobal('useState', <T>(key: string, init: () => T) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(init()));
    }

    return stateStore.get(key) as ReturnType<typeof ref<T>>;
  });
}

async function loadUseAprs() {
  vi.resetModules();
  stateStore.clear();
  stubUseState();
  const setHolderPorts = vi.fn();
  vi.stubGlobal('useCatPortLock', () => ({
    lockedPorts: ref<string[]>([]),
    setHolderPorts,
  }));
  vi.stubGlobal('useSavedRadios', () => ({
    radioById: () => undefined,
  }));
  vi.stubGlobal('useOperatorLicense', () => ({
    choiceForRadio: () => undefined,
    identityFor: () => ({ callSign: 'KF5UFJ' }),
  }));
  vi.stubGlobal('onScopeDispose', vi.fn());

  const mod = await import('~/composables/useAprs');
  return { useAprs: mod.useAprs, setHolderPorts };
}

describe('useAprs disconnect flush', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.resetModules();
    stateStore.clear();
  });

  it('releases the port hold when flush fails on disconnect', async () => {
    flushAprsStationWrites.mockRejectedValueOnce(new Error('flush failed'));
    const { useAprs, setHolderPorts } = await loadUseAprs();

    const scope = effectScope();
    await scope.run(async () => {
      const aprs = useAprs();
      aprs.cardPorts.value = { card1: '/dev/aprs' };
      aprs.receiveText('card1', 'N0CALL>APRS:>hello\n');

      await aprs.disconnect('card1');

      expect(aprs.cardPorts.value.card1).toBeUndefined();
      expect(setHolderPorts).toHaveBeenCalledWith('aprs', []);
    });

    scope.stop();
  });
});
