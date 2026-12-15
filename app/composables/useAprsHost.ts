import { effectScope } from 'vue';
import { ingestAprsAx25Ui } from '~/composables/useAprs';
import { aprsConnectBlocked } from '~/utils/cat-memory-transfer';
import { aprsPortMissingMessage } from '~/utils/aprs-d710';
import type { AprsHostLink } from '~/utils/aprs-host-profile';
import type { SavedRadioAprsBeacon } from '~/utils/aprs-beacon';
import { resolveAprsBeaconStationPoint, resolveBeaconForSend } from '~/utils/aprs-beacon-location';
import type { StationAntennaStore } from '~/utils/antenna-station';
import type { SavedRadio } from '~/utils/saved-radios';
import { createAprsHostSession, type AprsHostMessage, type AprsHostSession, type AprsHostSnapshot } from '~/utils/aprs-host-session';
import { aprsHoldPaths, nextAprsPortHolds } from '~/utils/aprs-session';
import { openAprsHostPort } from '~/utils/aprs-serial';
import type { AprsHostFlowControl, AprsHostSerialLines } from '~/utils/aprs-serial-options';
import { isPortMissingError } from '~/utils/serial-port-reconnect';
import { flushAprsStationWritesBestEffort } from '~/utils/aprs-station-persist';

const sessions = new Map<string, AprsHostSession>();

let stationLocationWatcherRegistered = false;

let beaconCatchUpRetainCount = 0;
let removeBeaconCatchUpListeners: (() => void) | undefined;
const beaconCatchUpReleaseByCard = new Map<string, () => void>();

function catchUpIntervalBeaconsForAllSessions(publish: (cardId: string) => void): void {
  for (const [cardId, session] of sessions) {
    void session.runBeaconIntervalDueCheck().then(() => publish(cardId));
  }
}

function retainBeaconCatchUpListeners(publish: (cardId: string) => void): () => void {
  if (import.meta.server || typeof document === 'undefined') {
    return () => undefined;
  }

  beaconCatchUpRetainCount += 1;

  if (!removeBeaconCatchUpListeners) {
    const onCatchUp = () => {
      catchUpIntervalBeaconsForAllSessions(publish);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        onCatchUp();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onCatchUp);
    removeBeaconCatchUpListeners = () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onCatchUp);
    };
  }

  return () => {
    beaconCatchUpRetainCount = Math.max(0, beaconCatchUpRetainCount - 1);

    if (beaconCatchUpRetainCount === 0) {
      removeBeaconCatchUpListeners?.();
      removeBeaconCatchUpListeners = undefined;
    }
  };
}

function releaseBeaconCatchUpForCard(cardId: string): void {
  beaconCatchUpReleaseByCard.get(cardId)?.();
  beaconCatchUpReleaseByCard.delete(cardId);
}

function attachBeaconCatchUpForCard(cardId: string, publish: (cardId: string) => void): void {
  releaseBeaconCatchUpForCard(cardId);
  beaconCatchUpReleaseByCard.set(cardId, retainBeaconCatchUpListeners(publish));
}

export function stationLocationWatchKey(store: StationAntennaStore, radios: readonly SavedRadio[]): string {
  const stationPart = store.stations
    .map((station) => [station.id, station.latitude ?? '', station.longitude ?? '', station.gridsquare ?? '', station.locationSource].join('\u{1f}'))
    .join('\u{1e}');
  const radioPart = radios.map((radio) => `${radio.id}\u{1f}${radio.stationId ?? ''}`).join('\u{1e}');

  return `${stationPart}\u{1d}|${radioPart}`;
}

function sessionFor(
  cardId: string,
  resolveBeaconSettings: (settings: SavedRadioAprsBeacon) => SavedRadioAprsBeacon | undefined,
): AprsHostSession {
  const existing = sessions.get(cardId);

  if (existing) {
    return existing;
  }

  const created = createAprsHostSession({
    useRetryClock: true,
    onAx25Ui(payload, origin) {
      ingestAprsAx25Ui(cardId, payload, { origin });
    },
    resolveBeaconSettings,
  });
  sessions.set(cardId, created);
  return created;
}

/**
 * Host KISS listener for one radio card.
 *
 * This is a different session from the menu 604 monitor. It uses the same
 * port hold list, so CAT, memory transfer, and the monitor cannot open the
 * adapter at the same time. Host Connect runs the module detection sequence.
 * Message frames are written only when Send is used, and only after an AX.25 UI frame.
 */
export function useAprsHost() {
  const { lockedPorts, setHolderPorts } = useCatPortLock();
  const { store: antennaStore } = useStationAntennas();
  const { radioById } = useSavedRadios();
  const monitorPorts = useState<Record<string, string>>('aprs-card-ports', () => ({}));
  const cardPorts = useState<Record<string, string>>('aprs-host-card-ports', () => ({}));
  const snapshots = useState<Record<string, AprsHostSnapshot>>('aprs-host-snapshots', () => ({}));
  const connecting = useState<Record<string, boolean>>('aprs-host-connecting', () => ({}));

  function publish(cardId: string): void {
    const session = sessions.get(cardId);
    snapshots.value = session ? { ...snapshots.value, [cardId]: session.snapshot() } : snapshots.value;
  }

  function resolveBeaconForCard(cardId: string, settings: SavedRadioAprsBeacon): SavedRadioAprsBeacon | undefined {
    const point = resolveAprsBeaconStationPoint(antennaStore.value, radioById(cardId)?.stationId);

    return resolveBeaconForSend(settings, point);
  }

  function getHostSession(cardId: string): AprsHostSession {
    return sessionFor(cardId, (settings) => resolveBeaconForCard(cardId, settings));
  }

  function refreshArmedStationIntervals(): void {
    for (const cardId of sessions.keys()) {
      const interval = sessions.get(cardId)?.getBeaconIntervalState();

      if (!interval || (interval.settings.locationSource ?? 'custom') !== 'station') {
        continue;
      }

      setBeaconInterval(cardId, {
        armed: true,
        minutes: interval.minutes,
        mine: interval.mine,
        settings: interval.settings,
      });
    }
  }

  function syncHolds(next: Record<string, string>): void {
    cardPorts.value = next;
    setHolderPorts('aprs', aprsHoldPaths(monitorPorts.value, next));
  }

  function watchCard(cardId: string): void {
    const hostSession = getHostSession(cardId);
    const listener = () => publish(cardId);
    hostSession.subscribe(listener);
    publish(cardId);

    if (hostSession.snapshot().connected) {
      attachBeaconCatchUpForCard(cardId, publish);
    }

    onScopeDispose(() => {
      hostSession.unsubscribe(listener);
      releaseBeaconCatchUpForCard(cardId);
    });
  }

  async function connect(
    cardId: string,
    path: string,
    baudRate: number,
    flowControl: AprsHostFlowControl = 'software',
    lines?: AprsHostSerialLines,
  ): Promise<void> {
    if (aprsConnectBlocked(lockedPorts.value, path, cardPorts.value[cardId])) {
      const hostSession = getHostSession(cardId);
      hostSession.unavailable('That serial port is already open for CAT, the monitor, or APRS. Disconnect it first.');
      publish(cardId);
      return;
    }

    connecting.value = { ...connecting.value, [cardId]: true };
    const hostSession = getHostSession(cardId);

    try {
      await hostSession.connect(path, async () => {
        try {
          return await openAprsHostPort(path, baudRate, flowControl, lines);
        } catch (cause) {
          if (isPortMissingError(cause)) {
            throw new Error(aprsPortMissingMessage(path));
          }

          throw cause;
        }
      }, { flowControl });

      if (hostSession.snapshot().connected) {
        syncHolds(nextAprsPortHolds(cardPorts.value, cardId, path));
        attachBeaconCatchUpForCard(cardId, publish);
      }
    } finally {
      connecting.value = { ...connecting.value, [cardId]: false };
      publish(cardId);
    }
  }

  function unavailable(cardId: string, message: string): void {
    getHostSession(cardId).unavailable(message);
    publish(cardId);
  }

  async function disconnect(cardId: string): Promise<void> {
    await sessions.get(cardId)?.disconnect();
    await flushAprsStationWritesBestEffort();
    releaseBeaconCatchUpForCard(cardId);
    syncHolds(nextAprsPortHolds(cardPorts.value, cardId, undefined));
    publish(cardId);
  }

  async function send(
    cardId: string,
    input: { mine: string; to: string; text: string },
  ): Promise<AprsHostMessage | undefined> {
    const message = await getHostSession(cardId).send(input);
    publish(cardId);
    return message;
  }

  function cancel(cardId: string, key: string): void {
    sessions.get(cardId)?.cancel(key);
    publish(cardId);
  }

  function setHostLink(cardId: string, link: AprsHostLink | undefined): void {
    getHostSession(cardId).setHostLink(link);
    publish(cardId);
  }

  function setIdentity(cardId: string, call: string): string | undefined {
    return getHostSession(cardId).setIdentity(call);
  }

  async function requestCommandPrompt(cardId: string): Promise<string | undefined> {
    const reason = await getHostSession(cardId).requestCommandPrompt();
    publish(cardId);
    return reason;
  }

  function cancelCommand(cardId: string): void {
    getHostSession(cardId).cancelCommand();
    publish(cardId);
  }

  async function enterHostKiss(cardId: string): Promise<string | undefined> {
    const reason = await getHostSession(cardId).enterHostKiss();
    publish(cardId);
    return reason;
  }

  function retryDetection(cardId: string): string | undefined {
    const reason = getHostSession(cardId).retryDetection();
    publish(cardId);
    return reason;
  }

  function clearTrace(cardId: string): void {
    sessions.get(cardId)?.clearTrace();
    publish(cardId);
  }

  function addKissDataListener(cardId: string, listener: (payload: Uint8Array) => void): () => void {
    return getHostSession(cardId).addKissDataListener(listener);
  }

  function addDisconnectHook(cardId: string, hook: () => Promise<void>): () => void {
    return getHostSession(cardId).addDisconnectHook(hook);
  }

  function packetSendBlock(cardId: string): string | undefined {
    return getHostSession(cardId).packetSendBlock();
  }

  async function writeKissData(cardId: string, payload: Uint8Array): Promise<string | undefined> {
    const reason = await getHostSession(cardId).writeKissData(payload);
    publish(cardId);
    return reason;
  }

  function setAckOptIn(cardId: string, on: boolean): string | undefined {
    const reason = getHostSession(cardId).setAckOptIn(on);
    publish(cardId);
    return reason;
  }

  async function sendBeacon(
    cardId: string,
    input: { mine: string; settings: SavedRadioAprsBeacon },
  ): Promise<{ ok: boolean; detail: string }> {
    const result = await getHostSession(cardId).sendBeacon(input);
    publish(cardId);
    return result;
  }

  function setBeaconInterval(
    cardId: string,
    input: { armed: boolean; minutes: number; mine: string; settings: SavedRadioAprsBeacon },
  ): string | undefined {
    const reason = getHostSession(cardId).setBeaconInterval(input);
    publish(cardId);
    return reason;
  }

  if (!stationLocationWatcherRegistered) {
    stationLocationWatcherRegistered = true;
    const scope = effectScope(true);

    scope.run(() => {
      const { store: watchedStore } = useStationAntennas();
      const { radios: watchedRadios } = useSavedRadios();

      watch(
        () => stationLocationWatchKey(watchedStore.value, watchedRadios.value),
        () => refreshArmedStationIntervals(),
      );
    });
  }

  return {
    snapshots,
    connecting,
    cardPorts,
    watchCard,
    connect,
    unavailable,
    disconnect,
    send,
    cancel,
    setIdentity,
    setHostLink,
    setAckOptIn,
    sendBeacon,
    setBeaconInterval,
    requestCommandPrompt,
    cancelCommand,
    enterHostKiss,
    retryDetection,
    clearTrace,
    addKissDataListener,
    addDisconnectHook,
    packetSendBlock,
    writeKissData,
  };
}
