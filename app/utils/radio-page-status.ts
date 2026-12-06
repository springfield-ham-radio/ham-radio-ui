import type { RadioBoardCard } from '~/composables/useRadioBoard';
import type { ConnectionStatus } from '~/utils/connection-status';

/** Status line under the Radio page title in AppPageHeader. */
export function radioPageStatusLine(openCount: number, connectedCount: number): string {
  if (openCount === 0) {
    return 'No radios open';
  }

  return `${openCount} open · ${connectedCount} connected`;
}

export function cardConnectionCountsAsConnected(status: ConnectionStatus): boolean {
  return status.state === 'connected' || status.state === 'degraded';
}

export function radioBoardConnectedCount(
  cards: readonly RadioBoardCard[],
  resolveStatus: (card: RadioBoardCard) => ConnectionStatus,
): number {
  return cards.filter((card) => cardConnectionCountsAsConnected(resolveStatus(card))).length;
}

export function radioCardCatConnected(card: RadioBoardCard | undefined, livePorts: readonly string[]): boolean {
  if (!card?.catPort || livePorts.length === 0) {
    return false;
  }

  return livePorts.includes(card.catPort);
}