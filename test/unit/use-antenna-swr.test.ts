// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAntennaSwr } from '../../app/composables/useAntennaSwr.ts';
import {
  ANTENNA_SWR_STORAGE_KEY,
  parseSwrStore,
  readSwrStore,
  type SwrSweep,
} from '../../app/utils/antenna-swr.ts';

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
    antennas: ref([{ id: 'ant-1' }, { id: 'ant-2' }]),
  }));
}

function sampleSweep(overrides: Partial<SwrSweep> = {}): SwrSweep {
  const now = 1_700_000_000_000;
  return {
    id: 'sweep-1',
    antennaId: 'ant-1',
    date: '2026-12-15',
    readings: [{ freqMHz: 146, swr: 1.4 }],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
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
      note: 'before',
      readings: [{ freqMHz: 144, swr: 1.8 }],
    });

    expect(created.antennaId).toBe('ant-1');
    expect(readSwrStore(new Set(['ant-1', 'ant-2'])).sweeps).toHaveLength(1);

    api.saveSweep(created.id, {
      date: '2026-12-11',
      note: 'after',
      readings: [{ freqMHz: 146, swr: 1.3 }],
    });

    const saved = parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY))?.sweeps[0];
    expect(saved?.date).toBe('2026-12-11');
    expect(saved?.readings[0]?.freqMHz).toBe(146);

    api.deleteSweep(created.id);
    expect(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY)).toContain('"sweeps":[]');
  });

  it('should delete sweeps for one antenna id', () => {
    stateStore.set('antenna-swr-store-hydrated', ref(true));
    stateStore.set(
      'antenna-swr-store',
      ref({
        version: 1,
        sweeps: [sampleSweep(), sampleSweep({ id: 'sweep-2', antennaId: 'ant-2' })],
      }),
    );
    const api = useAntennaSwr();

    api.removeSweepsForAntenna('ant-1');

    const stored = parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY));
    expect(stored.sweeps.map((sweep) => sweep.antennaId)).toEqual(['ant-2']);
  });
});
