import type { AprsHostSnapshot } from '~/utils/aprs-host-session';
import type { AprsSessionSnapshot } from '~/utils/aprs-session';
import type { RadioBoardCard } from '~/composables/useRadioBoard';
import {
  aprsConnectionView,
  aprsStatusBadge,
  type AprsConnectionMode,
  type AprsTncModeInput,
} from '~/utils/aprs-connection';
import { catCardConnectionStatus } from '~/utils/radio-card-cat-status';
import {
  aggregateConnection,
  connectionStateTable,
  type ConnectionStatus,
} from '~/utils/connection-status';
import {
  CAT_CONNECTING_CARD_ID_KEY,
  CAT_FAILED_CONNECT_CARD_ID_KEY,
} from '~/composables/useCardCatConnect';

export interface CardConnectionLookup {
  cards: readonly RadioBoardCard[];
  livePorts: readonly string[];
  catConnecting: boolean;
  catError: boolean;
  connectingCardId: string | undefined;
  failedConnectCardId: string | undefined;
  menuCaptureActive: (cardId: string) => boolean;
  aprsSnapshots: Readonly<Record<string, AprsSessionSnapshot | undefined>>;
  aprsHostSnapshots: Readonly<Record<string, AprsHostSnapshot | undefined>>;
  aprsMonitorConnecting: Readonly<Record<string, boolean>>;
  aprsHostConnecting: Readonly<Record<string, boolean>>;
}

export interface CardConnectionParts {
  entries: { source: string; status: ConnectionStatus }[];
  aggregate: ConnectionStatus;
}

function cardById(cards: readonly RadioBoardCard[], cardId: string): RadioBoardCard | undefined {
  return cards.find((card) => card.id === cardId);
}

function aprsCardConnectionStatus(
  cardId: string,
  lookup: CardConnectionLookup,
): ConnectionStatus {
  const snapshot = lookup.aprsSnapshots[cardId];
  const hostSnapshot = lookup.aprsHostSnapshots[cardId];
  const isConnected = snapshot?.connected === true;
  const kissListening = hostSnapshot?.connected === true;
  const passiveConnecting =
    lookup.aprsMonitorConnecting[cardId] === true && !kissListening && !isConnected;
  const hostConnecting = lookup.aprsHostConnecting[cardId] === true && !kissListening;

  const activeMode: AprsConnectionMode = kissListening
    ? 'host'
    : isConnected
      ? 'passive'
      : 'host';

  const connection = aprsConnectionView({
    mode: activeMode,
    passiveOpen: isConnected,
    hostOpen: kissListening,
    passiveConnecting,
    hostConnecting,
    kissConfirmed: hostSnapshot?.kissConfirmed === true,
  });

  const tnc: AprsTncModeInput = {
    open: connection.open,
    kissConfirmed: hostSnapshot?.kissConfirmed === true,
    detectPhase: hostSnapshot?.detectPhase,
    commandPhase: hostSnapshot?.commandPhase,
  };

  return aprsStatusBadge({ connection: connection.badge, tnc });
}

function catEntryForCard(cardId: string, lookup: CardConnectionLookup): ConnectionStatus {
  const card = cardById(lookup.cards, cardId);
  const port = card?.catPort;
  const visibleLiveCount =
    port === undefined ? 0 : lookup.livePorts.filter((livePort) => livePort === port).length;
  const connectingForCard = lookup.catConnecting && lookup.connectingCardId === cardId;
  const connectFailedForCard =
    lookup.failedConnectCardId === cardId && lookup.catError && !connectingForCard;

  return (
    catCardConnectionStatus({
      menuCaptureActive: lookup.menuCaptureActive(cardId),
      cardHasRadioId: true,
      visibleLiveCount,
      connectingForCard,
      connectFailedForCard,
    }) ?? { state: 'disconnected' }
  );
}

export function buildCardConnectionParts(
  cardId: string,
  lookup: CardConnectionLookup,
): CardConnectionParts {
  const entries: CardConnectionParts['entries'] = [
    { source: 'CAT', status: catEntryForCard(cardId, lookup) },
    { source: 'APRS', status: aprsCardConnectionStatus(cardId, lookup) },
  ];

  return {
    entries,
    aggregate: aggregateConnection(entries),
  };
}

export function buildCardConnectionStatus(
  cardId: string,
  lookup: CardConnectionLookup,
): ConnectionStatus {
  return buildCardConnectionParts(cardId, lookup).aggregate;
}

export function connectionSourceLine(source: string, status: ConnectionStatus): string {
  const word = status.label ?? connectionStateTable[status.state].label;
  return `${source}: ${word}`;
}

export function radioOpenPillTooltip(
  radioName: string,
  entries: { source: string; status: ConnectionStatus }[],
): string {
  const active = entries.filter((entry) => entry.status.state !== 'disconnected');

  if (active.length === 0) {
    return radioName;
  }

  return `${radioName}. ${active.map((entry) => connectionSourceLine(entry.source, entry.status)).join('. ')}`;
}

export function buildCardOpenPillStatus(
  cardId: string,
  radioName: string,
  lookup: CardConnectionLookup,
): ConnectionStatus {
  const { entries, aggregate } = buildCardConnectionParts(cardId, lookup);

  if (aggregate.state === 'disconnected') {
    return aggregate;
  }

  return {
    ...aggregate,
    tooltip: radioOpenPillTooltip(radioName, entries),
  };
}

export function radioOpenPillStateSuffix(status: ConnectionStatus): string | undefined {
  if (status.state === 'disconnected') {
    return undefined;
  }

  return `, ${(status.label ?? connectionStateTable[status.state].label).toLowerCase()}`;
}

export function radioOpenPillAccessibleName(
  radioName: string,
  status: ConnectionStatus,
): string {
  const suffix = radioOpenPillStateSuffix(status);

  return suffix ? `${radioName}${suffix}` : radioName;
}

export function useCardConnectionLookup(): ComputedRef<CardConnectionLookup> {
  const { cards } = useRadioBoard();
  const { liveRadios, connecting, error: catError } = useCat();
  const { menuCaptureActive } = useRadio();
  const monitor = useAprs();
  const host = useAprsHost();
  const connectingCardId = useState<string | undefined>(CAT_CONNECTING_CARD_ID_KEY, () => undefined);
  const failedConnectCardId = useState<string | undefined>(CAT_FAILED_CONNECT_CARD_ID_KEY, () => undefined);

  return computed(() => ({
    cards: cards.value,
    livePorts: liveRadios.value.map((radio) => radio.port),
    catConnecting: connecting.value,
    catError: Boolean(catError.value),
    connectingCardId: connectingCardId.value,
    failedConnectCardId: failedConnectCardId.value,
    menuCaptureActive,
    aprsSnapshots: monitor.snapshots.value,
    aprsHostSnapshots: host.snapshots.value,
    aprsMonitorConnecting: monitor.connecting.value,
    aprsHostConnecting: host.connecting.value,
  }));
}

/** Aggregated CAT and APRS connection status for one open radio card. */
export function useCardConnectionStatus(cardId: MaybeRefOrGetter<string | undefined>) {
  const lookup = useCardConnectionLookup();

  return computed(() => {
    const id = toValue(cardId);

    if (!id) {
      return { state: 'disconnected' } satisfies ConnectionStatus;
    }

    return buildCardConnectionStatus(id, lookup.value);
  });
}