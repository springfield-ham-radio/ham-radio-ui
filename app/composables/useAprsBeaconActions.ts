import { canonicalAx25Call } from '~/utils/aprs-ax25';
import { readSavedRadioAprsBeacon, type SavedRadioAprsBeacon } from '~/utils/aprs-beacon';

export function useAprsBeaconActions(cardId: MaybeRefOrGetter<string | undefined>, mine: Ref<string>) {
  const host = useAprsHost();
  const { radioById } = useSavedRadios();
  const snapshot = computed(() => {
    const id = toValue(cardId);

    return id ? host.snapshots.value[id] : undefined;
  });

  const lastBeaconLabel = computed(() => {
    const at = snapshot.value?.lastBeaconAt;

    if (!at) {
      return 'Last —';
    }

    const minutes = Math.max(0, Math.round((Date.now() - at) / 60_000));

    return minutes === 0 ? 'Last just now' : `Last ${minutes}m ago`;
  });

  async function beaconNow(): Promise<void> {
    const id = toValue(cardId);

    if (!id || canonicalAx25Call(mine.value) === undefined) {
      return;
    }

    const radio = radioById(id);
    const settings: SavedRadioAprsBeacon | undefined = radio ? readSavedRadioAprsBeacon(radio) : undefined;

    if (!settings) {
      return;
    }

    await host.sendBeacon(id, { mine: mine.value, settings });
  }

  return {
    snapshot,
    lastBeaconLabel,
    beaconNow,
  };
}