export const CAT_CONNECTING_CARD_ID_KEY = 'cat-connecting-card-id';
export const CAT_FAILED_CONNECT_CARD_ID_KEY = 'cat-failed-connect-card-id';

export function useCardCatConnectScope(cardId: MaybeRefOrGetter<string>) {
  const connectingCardId = useState<string | undefined>(CAT_CONNECTING_CARD_ID_KEY, () => undefined);
  // Single global id: another card's connect attempt clears this card's failed badge state.
  const failedConnectCardId = useState<string | undefined>(CAT_FAILED_CONNECT_CARD_ID_KEY, () => undefined);
  const { connecting, error } = useCat();

  const id = computed(() => toValue(cardId));

  const connectingForCard = computed(() => connecting.value && connectingCardId.value === id.value);

  const connectFailedForCard = computed(
    () => failedConnectCardId.value === id.value && Boolean(error.value) && !connectingForCard.value,
  );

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
  };
}
