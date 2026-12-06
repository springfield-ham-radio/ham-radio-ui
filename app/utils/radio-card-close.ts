export async function closeOpenRadioCard(
  id: string,
  deps: {
    memoryUnsaved: (cardId: string) => boolean;
    confirmDiscard: () => Promise<boolean>;
    catPortForCard: (cardId: string) => string | undefined;
    disconnect: (port: string) => Promise<void>;
    clearCardSession: (cardId: string) => void;
    closeCard: (cardId: string) => void;
  },
): Promise<void> {
  if (deps.memoryUnsaved(id) && !(await deps.confirmDiscard())) {
    return;
  }

  const port = deps.catPortForCard(id);

  if (port) {
    await deps.disconnect(port);
  }

  deps.clearCardSession(id);
  deps.closeCard(id);
}

