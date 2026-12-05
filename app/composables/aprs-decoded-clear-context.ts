import type { InjectionKey } from 'vue';

/** Called after Debug → APRS clears decoded lines so Stations/Map drop selection. */
export const aprsDecodedStationsResetKey: InjectionKey<() => void> = Symbol('aprs-decoded-stations-reset');