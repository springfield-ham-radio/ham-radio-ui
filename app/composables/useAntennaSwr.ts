import {
  antennaSwrHydratedRef,
  antennaSwrStoreRef,
} from '~/composables/antenna-swr-state';
import type { AntennaBandId } from '~/utils/antenna-types';
import {
  createSwrSweepId,
  readSwrStore,
  sortSwrReadings,
  writeSwrStore,
  type SwrReading,
  type SwrStore,
  type SwrSweep,
} from '~/utils/antenna-swr';

export function useAntennaSwr() {
  const { antennas } = useStationAntennas();
  const store = antennaSwrStoreRef();
  const hydrated = antennaSwrHydratedRef();

  function validIds(): Set<string> {
    return new Set(antennas.value.map((antenna) => antenna.id));
  }

  function antennaBandsByAntennaId(): Map<string, AntennaBandId[]> {
    return new Map(antennas.value.map((antenna) => [antenna.id, antenna.bands]));
  }

  function persist(next: SwrStore): void {
    writeSwrStore(next);
    store.value = next;
  }

  if (import.meta.client && !hydrated.value) {
    store.value = readSwrStore(validIds(), antennaBandsByAntennaId());
    hydrated.value = true;
  }

  function listSweeps(antennaId: string): SwrSweep[] {
    return store.value.sweeps
      .filter((sweep) => sweep.antennaId === antennaId)
      .sort((left, right) => right.date.localeCompare(left.date) || right.updatedAt - left.updatedAt);
  }

  function createSweep(
    antennaId: string,
    input: {
      date: string;
      bandId: AntennaBandId;
      powerW?: number;
      note?: string;
      readings: SwrReading[];
    },
  ): SwrSweep {
    const now = Date.now();
    const sweep: SwrSweep = {
      id: createSwrSweepId(now),
      antennaId,
      date: input.date,
      bandId: input.bandId,
      powerW: input.powerW,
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
    input: {
      date: string;
      bandId: AntennaBandId;
      powerW?: number;
      note?: string;
      readings: SwrReading[];
    },
  ): SwrSweep | undefined {
    const current = store.value.sweeps.find((sweep) => sweep.id === id);

    if (!current) {
      return undefined;
    }

    const updated: SwrSweep = {
      ...current,
      date: input.date,
      bandId: input.bandId,
      powerW: input.powerW,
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
    createSweep,
    saveSweep,
    deleteSweep,
  };
}
