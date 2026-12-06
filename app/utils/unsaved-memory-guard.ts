import type { RadioBoardCard } from '~/composables/useRadioBoard';
import { isRadioMemoryHistoryUnsaved, type RadioMemoryHistory } from '~/utils/radio-memory-history';

export type MemorySessionSnapshot = {
  memoryHistory?: RadioMemoryHistory;
};
import type { SavedRadio } from '~/utils/saved-radios';

export function cardMemoryUnsavedFromSessions(
  sessions: Record<string, MemorySessionSnapshot>,
  id: string,
): boolean {
  return isRadioMemoryHistoryUnsaved(sessions[id]?.memoryHistory);
}

export function anyCardMemoryUnsaved(sessions: Record<string, MemorySessionSnapshot>): boolean {
  return Object.keys(sessions).some((id) => cardMemoryUnsavedFromSessions(sessions, id));
}

/** Display names for open cards that still have unsaved memory edits. */
export function unsavedMemoryCardNames(
  sessions: Record<string, MemorySessionSnapshot>,
  cards: RadioBoardCard[],
  savedRadios: SavedRadio[],
): string[] {
  const names: string[] = [];

  for (const card of cards) {
    if (!cardMemoryUnsavedFromSessions(sessions, card.id)) {
      continue;
    }

    if (card.guest) {
      names.push(card.guest.name);
      continue;
    }

    const savedId = card.savedRadioId ?? card.id;
    const radio = savedRadios.find((entry) => entry.id === savedId);

    if (radio) {
      names.push(radio.name);
    }
  }

  return names;
}

export function quitUnsavedMemoryDescription(cardNames: string[]): string {
  if (cardNames.length === 0) {
    return '';
  }

  if (cardNames.length === 1) {
    return `Unsaved memory edits on ${cardNames[0]}.`;
  }

  return `Unsaved memory edits on ${cardNames.join(', ')}.`;
}

export async function guardUnsavedMemoryDiscard(options: {
  unsaved: boolean;
  confirm: () => Promise<boolean>;
  proceed: () => void | Promise<void>;
}): Promise<void> {
  if (!options.unsaved) {
    await options.proceed();
    return;
  }

  if (await options.confirm()) {
    await options.proceed();
  }
}
