import {
  addSweepToStore,
  createSwrSweepId,
  defaultSwrStore,
  parseSwrStore,
  pruneSwrStoreToAntennas,
  readSwrStore,
  removeSweepFromStore,
  removeSweepsForAntennaIds,
  replaceSweepInStore,
  serializeSwrStore,
  sortSwrReadings,
  sweepCountForAntenna,
  sweepsForAntenna,
  todayIsoDate,
  writeSwrStore,
  type SwrReading,
  type SwrStore,
  type SwrSweep,
} from '~/utils/antenna-swr';

export function useAntennaSwr() {
  const { antennas } = useStationAntennas();
  const store = useState<SwrStore>('antenna-swr-store', () => defaultSwrStore());
  const hydrated = useState('antenna-swr-store-hydrated', () => false);

  function validAntennaIdSet(): Set<string> {
    return new Set(antennas.value.map((antenna) => antenna.id));
  }

  function persist(next: SwrStore): void {
    const pruned = pruneSwrStoreToAntennas(next, [...validAntennaIdSet()]);
    const plain = parseSwrStore(serializeSwrStore(pruned));
    store.value = plain;
    writeSwrStore(plain);
  }

  if (import.meta.client && !hydrated.value) {
    store.value = readSwrStore(validAntennaIdSet());
    hydrated.value = true;
  }

  watch(
    () => antennas.value.map((antenna) => antenna.id).join(','),
    () => {
      if (!import.meta.client || !hydrated.value) {
        return;
      }

      const pruned = pruneSwrStoreToAntennas(store.value, [...validAntennaIdSet()]);

      if (pruned.sweeps.length !== store.value.sweeps.length) {
        persist(pruned);
      }
    },
  );

  function listSweeps(antennaId: string): SwrSweep[] {
    return sweepsForAntenna(store.value, antennaId);
  }

  function countSweeps(antennaId: string): number {
    return sweepCountForAntenna(store.value, antennaId);
  }

  function removeSweepsForAntenna(antennaId: string): void {
    removeSweepsForAntennas([antennaId]);
  }

  function removeSweepsForAntennas(antennaIds: readonly string[]): void {
    if (antennaIds.length === 0) {
      return;
    }

    persist(removeSweepsForAntennaIds(store.value, antennaIds));
  }

  function createSweep(
    antennaId: string,
    input: { date: string; note?: string; readings: SwrReading[] },
  ): SwrSweep {
    const now = Date.now();
    const sweep: SwrSweep = {
      id: createSwrSweepId(now),
      antennaId,
      date: input.date,
      note: input.note,
      readings: sortSwrReadings(input.readings),
      createdAt: now,
      updatedAt: now,
    };
    persist(addSweepToStore(store.value, sweep));
    return sweep;
  }

  function saveSweep(
    id: string,
    input: { date: string; note?: string; readings: SwrReading[] },
  ): SwrSweep | undefined {
    const current = store.value.sweeps.find((sweep) => sweep.id === id);

    if (!current) {
      return undefined;
    }

    const updated: SwrSweep = {
      ...current,
      date: input.date,
      note: input.note,
      readings: sortSwrReadings(input.readings),
      updatedAt: Date.now(),
    };
    persist(replaceSweepInStore(store.value, updated));
    return updated;
  }

  function deleteSweep(id: string): void {
    persist(removeSweepFromStore(store.value, id));
  }

  return {
    store,
    listSweeps,
    countSweeps,
    removeSweepsForAntenna,
    removeSweepsForAntennas,
    createSweep,
    saveSweep,
    deleteSweep,
    todayIsoDate,
  };
}
