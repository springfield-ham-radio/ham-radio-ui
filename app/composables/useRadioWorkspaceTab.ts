export function useRadioWorkspaceTab() {
  const activeTabByCard = useState<Record<string, string>>('radio-workspace-active-tab-by-card', () => ({}));

  function setRadioWorkspaceTab(cardId: string, tab: string): void {
    if (activeTabByCard.value[cardId] === tab) {
      return;
    }

    activeTabByCard.value = { ...activeTabByCard.value, [cardId]: tab };
  }

  function radioWorkspaceTabFor(cardId: string | undefined): string | undefined {
    return cardId ? activeTabByCard.value[cardId] : undefined;
  }

  function clearRadioWorkspaceTab(cardId: string): void {
    if (!(cardId in activeTabByCard.value)) {
      return;
    }

    const next = { ...activeTabByCard.value };
    delete next[cardId];
    activeTabByCard.value = next;
  }

  return {
    activeTabByCard,
    setRadioWorkspaceTab,
    radioWorkspaceTabFor,
    clearRadioWorkspaceTab,
  };
}
