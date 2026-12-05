const activeTabByCard = useState<Record<string, string>>('radio-workspace-active-tab-by-card', () => ({}));

export function setRadioWorkspaceTab(cardId: string, tab: string): void {
  if (activeTabByCard.value[cardId] === tab) {
    return;
  }

  activeTabByCard.value = { ...activeTabByCard.value, [cardId]: tab };
}

export function radioWorkspaceTabFor(cardId: string | undefined): string | undefined {
  return cardId ? activeTabByCard.value[cardId] : undefined;
}

export function clearRadioWorkspaceTab(cardId: string): void {
  if (!(cardId in activeTabByCard.value)) {
    return;
  }

  const next = { ...activeTabByCard.value };
  delete next[cardId];
  activeTabByCard.value = next;
}
