import { createAprsFoldState, type AprsFoldState, type AprsStation } from '~/utils/aprs-stations';

/** One station list for the whole app, keyed by callsign. */
export const aprsSharedStationList: AprsStation[] = [];
export const aprsSharedStationIndex = new Map<string, number>();

const listeners = new Set<() => void>();

export function createAprsSessionFoldState(): AprsFoldState {
  return createAprsFoldState({
    stations: aprsSharedStationList,
    stationIndex: aprsSharedStationIndex,
  });
}

export function subscribeAprsSharedStations(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyAprsSharedStationsChanged(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function replaceAprsSharedStations(stations: readonly AprsStation[]): void {
  aprsSharedStationList.length = 0;
  aprsSharedStationList.push(...stations.map((station) => ({ ...station })));
  rebuildAprsSharedStationIndex();
  notifyAprsSharedStationsChanged();
}

export function removeAprsSharedStations(callsigns: readonly string[]): void {
  if (callsigns.length === 0) {
    return;
  }

  const drop = new Set(callsigns);

  for (let index = aprsSharedStationList.length - 1; index >= 0; index -= 1) {
    if (drop.has(aprsSharedStationList[index]!.callsign)) {
      aprsSharedStationList.splice(index, 1);
    }
  }

  rebuildAprsSharedStationIndex();
  notifyAprsSharedStationsChanged();
}

export function rebuildAprsSharedStationIndex(): void {
  aprsSharedStationIndex.clear();

  for (let index = 0; index < aprsSharedStationList.length; index += 1) {
    aprsSharedStationIndex.set(aprsSharedStationList[index]!.callsign, index);
  }
}

export function clearAprsSharedStations(): void {
  aprsSharedStationList.length = 0;
  aprsSharedStationIndex.clear();
  notifyAprsSharedStationsChanged();
}