import { ref, shallowRef } from 'vue';
import { createAprsFoldState, type AprsFoldState, type AprsStation } from '~/utils/aprs-stations';

/** One ordered station list for the whole app (newest first). */
export const aprsSharedStationList: AprsStation[] = [];
export const aprsSharedStationByCall = new Map<string, AprsStation>();

/** Shallow ref over the shared list (legacy). */
export const aprsSharedStationsRef = shallowRef(aprsSharedStationList);

/** New array identity after each `notifyAprsSharedStationsChanged` (one shallow copy per publish). */
export let aprsSharedStationsPublished: readonly AprsStation[] = aprsSharedStationList;

/** Bumped on every shared-list edit so computeds and watches re-run. */
export const aprsSharedStationsGeneration = ref(0);

function publishSharedStationsView(): void {
  aprsSharedStationsPublished = [...aprsSharedStationList];
  aprsSharedStationsGeneration.value += 1;
}

const listeners = new Set<() => void>();

export function createAprsSessionFoldState(): AprsFoldState {
  return createAprsFoldState({
    stations: aprsSharedStationList,
    stationByCall: aprsSharedStationByCall,
  });
}

export function subscribeAprsSharedStations(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyAprsSharedStationsChanged(): void {
  publishSharedStationsView();

  for (const listener of listeners) {
    listener();
  }
}

export function replaceAprsSharedStations(stations: readonly AprsStation[]): void {
  aprsSharedStationList.length = 0;
  aprsSharedStationByCall.clear();

  for (const station of stations) {
    const copy = { ...station };
    aprsSharedStationList.push(copy);
    aprsSharedStationByCall.set(copy.callsign, copy);
  }

  notifyAprsSharedStationsChanged();
}

export function pruneAprsSharedStationsOlderThan(cutoffMs: number): void {
  let changed = false;

  for (let index = aprsSharedStationList.length - 1; index >= 0; index -= 1) {
    const station = aprsSharedStationList[index]!;
    const heard = Date.parse(station.lastHeardAt);

    if (!Number.isFinite(heard) || heard >= cutoffMs) {
      continue;
    }

    aprsSharedStationList.splice(index, 1);

    if (aprsSharedStationByCall.get(station.callsign) === station) {
      aprsSharedStationByCall.delete(station.callsign);
    }

    changed = true;
  }

  if (changed) {
    notifyAprsSharedStationsChanged();
  }
}

export function clearAprsSharedStations(): void {
  aprsSharedStationList.length = 0;
  aprsSharedStationByCall.clear();
  notifyAprsSharedStationsChanged();
}

const savedCountListeners = new Set<() => void>();

export function subscribeAprsSavedStationCount(listener: () => void): () => void {
  savedCountListeners.add(listener);
  return () => {
    savedCountListeners.delete(listener);
  };
}

export function notifyAprsSavedStationCountChanged(): void {
  for (const listener of savedCountListeners) {
    listener();
  }
}
