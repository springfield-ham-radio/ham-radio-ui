import type { RadioBoardCard } from '~/composables/useRadioBoard';
import type { SavedRadio } from '~/utils/saved-radios';

const MISSING_SAVED_RADIO_LABEL = 'Unnamed radio';

/** Display names for open cards that still have unsaved memory edits. */
export function unsavedMemoryCardNames(
  cards: RadioBoardCard[],
  savedRadios: SavedRadio[],
  isUnsaved: (cardId: string) => boolean,
): string[] {
  const names: string[] = [];

  for (const card of cards) {
    if (!isUnsaved(card.id)) {
      continue;
    }

    if (card.guest) {
      names.push(card.guest.name);
      continue;
    }

    const savedId = card.savedRadioId ?? card.id;
    const radio = savedRadios.find((entry) => entry.id === savedId);
    names.push(radio?.name ?? MISSING_SAVED_RADIO_LABEL);
  }

  return names;
}

export function quitUnsavedMemoryDescription(cardNames: string[]): string {
  if (cardNames.length === 0) {
    return '';
  }

  return `Unsaved memory edits on ${cardNames.join(', ')}.`;
}

