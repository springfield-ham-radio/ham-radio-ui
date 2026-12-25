import { canonicalAx25Call } from '~/utils/aprs-ax25';
import type { SavedRadioAprsBeacon } from '~/utils/aprs-beacon';
import { formatAprsAge } from '~/utils/aprs-station-filter';

export function aprsLastBeaconLabel(lastBeaconAt: number | undefined, nowMs: number): string | undefined {
  if (lastBeaconAt === undefined) {
    return undefined;
  }

  const age = formatAprsAge(new Date(lastBeaconAt).toISOString(), nowMs);

  if (age === 'Never') {
    return 'Never';
  }

  return `Last ${age} ago`;
}

export function useAprsBeaconActions(
  cardId: MaybeRefOrGetter<string | undefined>,
  mine: Ref<string>,
  nowMs: Ref<number>,
  fallback: {
    /** Used when the card has no saved beacon (dev landing guest card). */
    settings?: MaybeRefOrGetter<SavedRadioAprsBeacon | undefined>;
    lastBeaconAt?: MaybeRefOrGetter<number | undefined>;
  } = {},
) {
  const host = useAprsHost();
  const toast = useToast();
  const { radioById } = useSavedRadios();
  const snapshot = computed(() => {
    const id = toValue(cardId);

    return id ? host.snapshots.value[id] : undefined;
  });
  const settings = computed<SavedRadioAprsBeacon | undefined>(
    () => radioById(toValue(cardId))?.aprsBeacon ?? toValue(fallback.settings),
  );
  const sending = ref(false);

  const lastBeaconLabel = computed(() => aprsLastBeaconLabel(snapshot.value?.lastBeaconAt ?? toValue(fallback.lastBeaconAt), nowMs.value));

  /** Why Beacon now is unavailable, or undefined when it can send. */
  const beaconBlock = computed(() => {
    if (canonicalAx25Call(mine.value) === undefined) {
      return 'Set My callsign to beacon.';
    }

    if (!settings.value) {
      return 'Set the beacon position and symbol first.';
    }

    return undefined;
  });

  async function beaconNow(): Promise<void> {
    const id = toValue(cardId);
    const beacon = settings.value;

    if (!id || !beacon || beaconBlock.value || sending.value) {
      return;
    }

    sending.value = true;

    try {
      const result = await host.sendBeacon(id, { mine: mine.value, settings: beacon });

      if (!result.ok) {
        toast.add({ title: 'Beacon not sent', description: result.detail, color: 'warning', icon: 'i-lucide-radio-tower' });
      }
    } catch (cause) {
      toast.add({
        title: 'Beacon not sent',
        description: cause instanceof Error ? cause.message : String(cause),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    } finally {
      sending.value = false;
    }
  }

  return {
    snapshot,
    lastBeaconLabel,
    beaconBlock,
    beaconSending: sending,
    beaconNow,
  };
}
