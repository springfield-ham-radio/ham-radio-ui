// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAntennaSwr } from '../../app/composables/useAntennaSwr.ts';
import { ANTENNA_SWR_STORAGE_KEY, parseSwrStore } from '../../app/utils/antenna-swr.ts';

const stateStore = new Map<string, ReturnType<typeof ref>>();

function installTestState(): void {
  stateStore.clear();
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
    }

    return stateStore.get(key)!;
  });
  vi.stubGlobal('watch', vi.fn());
  vi.stubGlobal('import.meta', { client: true });
  vi.stubGlobal('useStationAntennas', () => ({
    antennas: ref([
      { id: 'ant-1', bands: ['2m'] },
      { id: 'ant-2', bands: ['70cm'] },
    ]),
  }));
}

describe('useAntennaSwr', () => {
  beforeEach(() => {
    installTestState();
    localStorage.clear();
    stateStore.set('antenna-swr-store-hydrated', ref(false));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should add, edit, and delete sweeps in localStorage', () => {
    const api = useAntennaSwr();
    const created = api.createSweep('ant-1', {
      date: '2026-12-10',
      bandId: '2m',
      readings: [{ freqMHz: 144, swr: 1.8 }],
    });

    expect(created.antennaId).toBe('ant-1');
    expect(parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY))?.sweeps).toHaveLength(1);

    api.saveSweep(created.id, {
      date: '2026-12-11',
      bandId: '2m',
      readings: [{ freqMHz: 146, swr: 1.3 }],
    });

    expect(parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY))?.sweeps[0]?.date).toBe('2026-12-11');

    api.deleteSweep(created.id);
    expect(parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY))?.sweeps).toEqual([]);
  });
});
