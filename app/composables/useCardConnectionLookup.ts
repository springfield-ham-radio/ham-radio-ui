import { aprsReceiveProfile } from '~/utils/aprs-capability';
import type { AprsHostSnapshot } from '~/utils/aprs-host-session';
import type { AprsSessionSnapshot } from '~/utils/aprs-session';
import type { RadioBoardCard } from '~/composables/useRadioBoard';
import {
  aprsCardStatus,
  type AprsConnectionMode,
} from '~/utils/aprs-connection';
import { catConnectFlags, CAT_CONNECTING_CARD_ID_KEY, CAT_FAILED_CONNECT_CARD_ID_KEY } from '~/composables/useCardCatConnect';
import { catCardConnectionStatus } from '~/utils/radio-card-cat-status';
import {
  aggregateConnection,
  connectionStateTable,
  type ConnectionStatus,
} from '~/utils/connection-status';
import type { SavedRadio } from '~/utils/saved-radios';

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
  aprsSelectedModes: Readonly<Record<string, AprsConnectionMode>>;
}

export interface CardConnectionParts {
  entries: { source: string; status: ConnectionStatus }[];
  aggregate: ConnectionStatus;
}

export interface CardOpenPillPresentation {
  badge: ConnectionStatus;
  suffix: string | undefined;
}

function aprsEntryForCard(cardId: string, lookup: CardConnectionLookup): ConnectionStatus {
  const snapshot = lookup.aprsSnapshots[cardId];
  const hostSnapshot = lookup.aprsHostSnapshots[cardId];

  return aprsCardStatus({
    selectedMode: lookup.aprsSelectedModes[cardId] ?? 'passive',
    passiveOpen: snapshot?.connected === true,
    hostOpen: hostSnapshot?.connected === true,
    passiveConnecting: lookup.aprsMonitorConnecting[cardId] === true,
    hostConnecting: lookup.aprsHostConnecting[cardId] === true,
    host: hostSnapshot
      ? {
          kissConfirmed: hostSnapshot.kissConfirmed,
          detectPhase: hostSnapshot.detectPhase,
          commandPhase: hostSnapshot.commandPhase,
        }
      : undefined,
  }).status;
}

function catEntryForCard(cardId: string, lookup: CardConnectionLookup): ConnectionStatus {
  const card = lookup.cards.find((entry) => entry.id === cardId);
  const port = card?.catPort;
  const visibleLiveCount =
    port === undefined ? 0 : lookup.livePorts.filter((livePort) => livePort === port).length;
  const { connectingForCard, connectFailedForCard } = catConnectFlags(cardId, {
    connecting: lookup.catConnecting,
    error: lookup.catError,
    connectingCardId: lookup.connectingCardId,
    failedConnectCardId: lookup.failedConnectCardId,
  });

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
    { source: 'APRS', status: aprsEntryForCard(cardId, lookup) },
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

export function activeConnectionSourceTooltip(
  entries: { source: string; status: ConnectionStatus }[],
): string {
  const active = entries.filter((entry) => entry.status.state !== 'disconnected');
  return active.map((entry) => connectionSourceLine(entry.source, entry.status)).join('. ');
}

export function pillStateSuffixFromAggregate(
  aggregate: ConnectionStatus,
): string | undefined {
  if (aggregate.state === 'disconnected') {
    return undefined;
  }

  const defaultWord = connectionStateTable[aggregate.state].label;
  const word = aggregate.label === undefined ? defaultWord.toLowerCase() : aggregate.label;

  return `, ${word}`;
}

export function buildCardOpenPillStatus(
  cardId: string,
  radioName: string,
  lookup: CardConnectionLookup,
): CardOpenPillPresentation {
  const { entries, aggregate } = buildCardConnectionParts(cardId, lookup);

  if (aggregate.state === 'disconnected') {
    return { badge: aggregate, suffix: undefined };
  }

  return {
    badge: {
      state: aggregate.state,
      label: radioName,
      tooltip: activeConnectionSourceTooltip(entries),
    },
    suffix: pillStateSuffixFromAggregate(aggregate),
  };
}

function aprsSelectedModeForCard(
  card: RadioBoardCard,
  radio: SavedRadio | undefined,
  configurations: readonly { id: { model: string | number } }[],
  requestedModes: Readonly<Record<string, AprsConnectionMode | undefined>>,
): AprsConnectionMode {
  const model = radio?.model ?? card.guest?.model;
  const config = configurations.find((item) => String(item.id.model) === model);
  const profile = aprsReceiveProfile({
    config,
    model,
    name: radio?.name ?? card.guest?.name,
  });

  if (profile?.passive === false) {
    return 'host';
  }

  const chosen = requestedModes[card.id];

  if (chosen) {
    return chosen;
  }

  return profile?.host ? 'host' : 'passive';
}

export function useCardConnectionLookup(): ComputedRef<CardConnectionLookup> {
  const { cards } = useRadioBoard();
  const { radios } = useSavedRadios();
  const { configurations, menuCaptureActive } = useRadio();
  const { liveRadios, connecting, error: catError } = useCat();
  const monitor = useAprs();
  const host = useAprsHost();
  const { requestedModes } = useAprsTncMode();
  const connectingCardId = useState<string | undefined>(CAT_CONNECTING_CARD_ID_KEY, () => undefined);
  const failedConnectCardId = useState<string | undefined>(CAT_FAILED_CONNECT_CARD_ID_KEY, () => undefined);

  return computed(() => {
    const aprsSelectedModes: Record<string, AprsConnectionMode> = {};

    for (const card of cards.value) {
      const radio = radios.value.find((entry) => entry.id === card.savedRadioId);
      aprsSelectedModes[card.id] = aprsSelectedModeForCard(
        card,
        radio,
        configurations.value,
        requestedModes.value,
      );
    }

    return {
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
      aprsSelectedModes,
    };
  });
}