export function useRadioWorkspaceTabRegistry() {
  const activeTabByCard = useState<Record<string, string>>('radio-workspace-active-tab-by-card', () => ({}));

  function setActiveTab(cardId: string, tab: string): void {
    if (activeTabByCard.value[cardId] === tab) {
      return;
    }

    activeTabByCard.value = { ...activeTabByCard.value, [cardId]: tab };
  }

  function activeTabFor(cardId: string | undefined): string | undefined {
    return cardId ? activeTabByCard.value[cardId] : undefined;
  }

  function requestActiveTab(cardId: string, tab: string): void {
    setActiveTab(cardId, tab);
  }

  return {
    activeTabByCard,
    setActiveTab,
    activeTabFor,
    requestActiveTab,
  };
}