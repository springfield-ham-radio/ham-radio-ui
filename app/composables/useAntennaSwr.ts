import {
  createSwrSweepId,
  defaultSwrStore,
  parseSwrStore,
  pruneSwrStoreToAntennas,
  readSwrStore,
  removeSweepsForAntennaIds,
  serializeSwrStore,
  sortSwrReadings,
  sweepCountForAntenna,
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

  function validIds(): string[] {
    return antennas.value.map((antenna) => antenna.id);
  }

  function persist(next: SwrStore): void {
    const pruned = pruneSwrStoreToAntennas(next, validIds());
    store.value = parseSwrStore(serializeSwrStore(pruned));
    writeSwrStore(store.value);
  }

  if (import.meta.client && !hydrated.value) {
    store.value = readSwrStore(new Set(validIds()));
    hydrated.value = true;
  }

  watch(
    () => validIds().join(','),
    () => {
      if (!import.meta.client || !hydrated.value) {
        return;
      }

      const pruned = pruneSwrStoreToAntennas(store.value, validIds());

      if (pruned.sweeps.length !== store.value.sweeps.length) {
        persist(pruned);
      }
    },
  );

  function listSweeps(antennaId: string): SwrSweep[] {
    return store.value.sweeps
      .filter((sweep) => sweep.antennaId === antennaId)
      .sort((left, right) => right.date.localeCompare(left.date) || right.updatedAt - left.updatedAt);
  }

  function countSweeps(antennaId: string): number {
    return sweepCountForAntenna(store.value, antennaId);
  }

  function removeSweepsForAntenna(antennaId: string): void {
    persist(removeSweepsForAntennaIds(store.value, [antennaId]));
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
    persist({ version: 1, sweeps: [...store.value.sweeps, sweep] });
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
    persist({
      version: 1,
      sweeps: store.value.sweeps.map((entry) => (entry.id === id ? updated : entry)),
    });
    return updated;
  }

  function deleteSweep(id: string): void {
    persist({ version: 1, sweeps: store.value.sweeps.filter((sweep) => sweep.id !== id) });
  }

  return {
    store,
    listSweeps,
    countSweeps,
    removeSweepsForAntenna,
    createSweep,
    saveSweep,
    deleteSweep,
    todayIsoDate,
  };
}
