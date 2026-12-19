export const CAT_CONNECTING_CARD_ID_KEY = 'cat-connecting-card-id';
export const CAT_FAILED_CONNECT_CARD_ID_KEY = 'cat-failed-connect-card-id';

export function catConnectFlags(
  cardId: string,
  input: {
    connecting: boolean;
    error: unknown;
    connectingCardId: string | undefined;
    failedConnectCardId: string | undefined;
  },
): { connectingForCard: boolean; connectFailedForCard: boolean } {
  const connectingForCard = input.connecting && input.connectingCardId === cardId;
  const connectFailedForCard =
    input.failedConnectCardId === cardId && Boolean(input.error) && !connectingForCard;

  return { connectingForCard, connectFailedForCard };
}

export function useCardCatConnectScope(cardId: MaybeRefOrGetter<string>) {
  const connectingCardId = useState<string | undefined>(CAT_CONNECTING_CARD_ID_KEY, () => undefined);
  // Single global id: another card's connect attempt clears this card's failed badge state.
  const failedConnectCardId = useState<string | undefined>(CAT_FAILED_CONNECT_CARD_ID_KEY, () => undefined);
  const { connecting, error, failedConnectReport } = useCat();

  const id = computed(() => toValue(cardId));

  const flags = computed(() =>
    catConnectFlags(id.value, {
      connecting: connecting.value,
      error: error.value,
      connectingCardId: connectingCardId.value,
      failedConnectCardId: failedConnectCardId.value,
    }),
  );

  const connectingForCard = computed(() => flags.value.connectingForCard);

  const connectFailedForCard = computed(() => flags.value.connectFailedForCard);

  function beginConnectAttempt(): void {
    connectingCardId.value = id.value;
    failedConnectCardId.value = undefined;
  }

  function markConnectFailed(): void {
    failedConnectCardId.value = id.value;
  }

  function clearConnectAttempt(): void {
    if (connectingCardId.value === id.value) {
      connectingCardId.value = undefined;
    }

    if (failedConnectCardId.value === id.value) {
      failedConnectCardId.value = undefined;
    }
  }

  watch(connecting, (active) => {
    if (!active && connectingCardId.value === id.value) {
      connectingCardId.value = undefined;
    }
  });

  return {
    connectingForCard,
    connectFailedForCard,
    beginConnectAttempt,
    markConnectFailed,
    clearConnectAttempt,
    connectError: error,
    connectErrorReport: failedConnectReport,
  };
}
