export function useRadioWorkspaceChannelFilter() {
  const filterActiveByCard = useState<Record<string, boolean>>(
    'radio-workspace-channel-filter-by-card',
    () => ({}),
  );

  function setChannelFilterActiveForCard(cardId: string, active: boolean): void {
    if (filterActiveByCard.value[cardId] === active) {
      return;
    }

    filterActiveByCard.value = { ...filterActiveByCard.value, [cardId]: active };
  }

  function channelFilterActiveForCard(cardId: string | undefined): boolean {
    return cardId ? Boolean(filterActiveByCard.value[cardId]) : false;
  }

  return {
    setChannelFilterActiveForCard,
    channelFilterActiveForCard,
  };
}
