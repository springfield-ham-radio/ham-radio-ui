import { aprsSharedStationList, subscribeAprsSharedStations } from '~/utils/aprs-shared-stations';
import type { AprsStation } from '~/utils/aprs-stations';

/** Shared heard stations for the whole app, including rows loaded from SQLite. */
export function useAprsSharedStations(): Ref<readonly AprsStation[]> {
  const revision = useState('aprs-shared-station-revision', () => 0);

  onMounted(() => subscribeAprsSharedStations(() => {
    revision.value += 1;
  }));

  return computed(() => {
    void revision.value;
    return aprsSharedStationList.map((station) => ({ ...station }));
  });
}