import type { RadioBoardCard } from '~/composables/useRadioBoard';

/** Status line under the Radio page title in AppPageHeader. */
export function radioPageStatusLine(openCount: number, connectedCount: number): string {
  if (openCount === 0) {
    return 'No radios open';
  }

  return `${openCount} open · ${connectedCount} connected`;
}

export function radioBoardConnectedCount(cards: readonly RadioBoardCard[], livePorts: readonly string[]): number {
  if (cards.length === 0 || livePorts.length === 0) {
    return 0;
  }

  const ports = new Set(livePorts);

  return cards.filter((card) => card.catPort !== undefined && ports.has(card.catPort)).length;
}

export function radioCardCatConnected(card: RadioBoardCard | undefined, livePorts: readonly string[]): boolean {
  if (!card?.catPort || livePorts.length === 0) {
    return false;
  }

  return livePorts.includes(card.catPort);
}
