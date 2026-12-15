import { aprsSharedStationsGeneration, aprsSharedStationsPublished } from '~/utils/aprs-shared-stations';
import type { AprsStation } from '~/utils/aprs-stations';

/** Shared heard stations for the whole app, including rows loaded from SQLite. */
export function useAprsSharedStations(): ComputedRef<readonly AprsStation[]> {
  return computed(() => (aprsSharedStationsGeneration.value, aprsSharedStationsPublished));
}
