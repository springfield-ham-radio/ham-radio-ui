import type { RadioBoardCard } from '~/composables/useRadioBoard';

/** Pop-out windows reuse main-window snapshots via localStorage. */
export function useRadioPopoutSync() {
  const { ensureCard } = useRadioBoard();
  const { applyPopoutSessionSnapshot } = useRadio();

  function openGuestCardFromPopout(card: RadioBoardCard): void {
    ensureCard(card);
  }

  function patchSessionForPopoutSync(
    cardId: string,
    session: Parameters<typeof applyPopoutSessionSnapshot>[1],
  ): void {
    applyPopoutSessionSnapshot(cardId, session);
  }

  return {
    openGuestCardFromPopout,
    patchSessionForPopoutSync,
  };
}
