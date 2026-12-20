import { clearMenuCaptureCardChromeState } from '~/utils/menu-capture-shared-state';
import { useRadioWorkspaceTab } from '~/composables/useRadioWorkspaceTab';
import { clearMenuCaptureStopSessionState } from '~/utils/menu-capture-stop-session';
import { landingFixtureActiveOnClient } from '~/utils/landing-fixture-guard';
import {
  assignCardToFocusedPane,
  clearPane,
  initialSplitFromFocused,
  layoutUsesSplit,
  reconcileSplitAssignment,
  type SplitPaneAssignment,
  type SplitPaneSide,
} from '~/utils/radio-board-split';
import {
  planOpenRadioBySidebarIndex,
  planOpenRadioCycle,
  type OpenRadioActivationPlan,
  type RadioBoardShortcutContext,
} from '~/utils/radio-board-open-shortcuts';
import {
  focusedCardAfterHydrate,
  hydratedBoardCards,
  persistedBoardOpenIds,
  readRadioBoardSettings,
  reconcileOpenRadioIds,
  writeRadioBoardSettings,
  type GuestRadio,
  type RadioBoardLayout,
} from '~/utils/radio-board';

export interface RadioBoardCard {
  id: string;
  /** Preferences radio. Absent when this card is a guest clone. */
  savedRadioId?: string;
  /** Clone that was not added under Preferences. */
  guest?: GuestRadio;
  /** Serial port used the last time CAT connected for this card. */
  catPort?: string;
}

/**
 * Which saved radios are open on the Radio page, and how their cards are laid out.
 *
 * Memory for each card lives with `useRadio`. This store only tracks the board.
 */
export function useRadioBoard() {
  const { clearRadioWorkspaceTab } = useRadioWorkspaceTab();
  const menuCapturePortHolds = useState<Record<string, string>>('menu-capture-port-holds', () => ({}));
  const cards = useState<RadioBoardCard[]>('radio-board-cards', () => []);
  const layout = useState<RadioBoardLayout>('radio-board-layout', () => 'single');
  const focusedCardId = useState<string | undefined>('radio-board-focus', () => undefined);
  const splitLeftId = useState<string | undefined>('radio-board-split-left', () => undefined);
  const splitRightId = useState<string | undefined>('radio-board-split-right', () => undefined);
  const splitFocus = useState<SplitPaneSide>('radio-board-split-focus', () => 'left');
  /** Card that Read or Write was opened for, so the dialog does not follow a later click. */
  const transferCardId = useState<string | undefined>('radio-transfer-card', () => undefined);
  const hydrated = useState('radio-board-hydrated', () => false);

  const openIds = computed(() => persistedBoardOpenIds(cards.value));

  function splitAssignment(): SplitPaneAssignment {
    return {
      leftId: splitLeftId.value,
      rightId: splitRightId.value,
      focus: splitFocus.value,
    };
  }

  function applySplitAssignment(assignment: SplitPaneAssignment): void {
    splitLeftId.value = assignment.leftId;
    splitRightId.value = assignment.rightId;
    splitFocus.value = assignment.focus;
  }

  function syncSplitAfterOpenChange(): void {
    if (!layoutUsesSplit(layout.value)) {
      return;
    }

    const reconciled = reconcileSplitAssignment(
      splitAssignment(),
      cards.value.map((card) => card.id),
    );
    applySplitAssignment(reconciled);
  }

  function persist(): void {
    if (landingFixtureActiveOnClient()) {
      return;
    }

    writeRadioBoardSettings({
      layout: layout.value,
      openIds: openIds.value,
      focusedId: focusedCardId.value,
      splitLeftId: splitLeftId.value,
      splitRightId: splitRightId.value,
      splitFocus: splitFocus.value,
    });
  }

  /**
   * Restore layout and open cards once saved-radio ids are known.
   */
  function hydrate(validIds: readonly string[]): void {
    if (!import.meta.client || hydrated.value) {
      return;
    }

    const stored = readRadioBoardSettings();
    const open = reconcileOpenRadioIds(stored.openIds, validIds);
    const nextCards = hydratedBoardCards(cards.value, open);
    layout.value = stored.layout;
    cards.value = nextCards;
    focusedCardId.value = focusedCardAfterHydrate(stored.focusedId ?? focusedCardId.value, nextCards);
    const initialSplit =
      stored.splitLeftId || stored.splitRightId
        ? {
            leftId: stored.splitLeftId,
            rightId: stored.splitRightId,
            focus: stored.splitFocus ?? 'left',
          }
        : initialSplitFromFocused(focusedCardId.value, nextCards.map((card) => card.id));
    applySplitAssignment(
      reconcileSplitAssignment(initialSplit, nextCards.map((card) => card.id)),
    );
    hydrated.value = true;
  }

  function cardById(id: string | undefined): RadioBoardCard | undefined {
    if (!id) {
      return undefined;
    }

    return cards.value.find((card) => card.id === id);
  }

  function focusCard(id: string): void {
    if (!cards.value.some((card) => card.id === id)) {
      return;
    }

    focusedCardId.value = id;

    if (layoutUsesSplit(layout.value)) {
      const pane = splitLeftId.value === id ? 'left' : splitRightId.value === id ? 'right' : splitFocus.value;
      splitFocus.value = pane;
    }

    persist();
  }

  function focusSplitPane(side: SplitPaneSide): void {
    splitFocus.value = side;
    const id = side === 'left' ? splitLeftId.value : splitRightId.value;

    if (id) {
      focusedCardId.value = id;
    }

    persist();
  }

  function selectCardFromSidebar(id: string): void {
    if (!cards.value.some((card) => card.id === id)) {
      openCard(id);
      return;
    }

    if (layoutUsesSplit(layout.value)) {
      applySplitAssignment(assignCardToFocusedPane(splitAssignment(), id));
      focusedCardId.value = id;
      persist();
      return;
    }

    focusCard(id);
  }

  function openCard(savedRadioId: string): void {
    const existing = cards.value.find((card) => card.savedRadioId === savedRadioId);

    if (existing) {
      selectCardFromSidebar(existing.id);
      return;
    }

    cards.value = [...cards.value, { id: savedRadioId, savedRadioId }];
    focusedCardId.value = savedRadioId;

    if (layoutUsesSplit(layout.value)) {
      applySplitAssignment(assignCardToFocusedPane(splitAssignment(), savedRadioId));
    }

    syncSplitAfterOpenChange();
    persist();
  }

  /**
   * Open a card for a clone that is not saved under Preferences.
   * The card lasts until it is closed or the app reloads.
   */
  /** Restore a board card from pop-out shared storage (preserves card id). */
  function ensureCard(card: RadioBoardCard): void {
    if (cardById(card.id)) {
      return;
    }

    cards.value = [...cards.value, card];
    focusedCardId.value = card.id;
    syncSplitAfterOpenChange();
    persist();
  }

  function openGuestCard(guest: GuestRadio): string {
    const id = crypto.randomUUID();
    cards.value = [...cards.value, { id, guest }];
    focusedCardId.value = id;

    if (layoutUsesSplit(layout.value)) {
      applySplitAssignment(assignCardToFocusedPane(splitAssignment(), id));
    }

    syncSplitAfterOpenChange();
    persist();
    return id;
  }

  /** Turn a guest card into a saved-radio card. The id stays the same, so its session and transfers carry over. */
  function promoteGuestCard(id: string): void {
    cards.value = cards.value.map((card) => {
      if (card.id !== id || !card.guest) {
        return card;
      }

      const rest = { ...card };
      delete rest.guest;
      return { ...rest, savedRadioId: id };
    });
    persist();
  }

  function closeCard(id: string): void {
    const card = cardById(id);
    const savedRadioId = card?.savedRadioId ?? id;

    clearRadioWorkspaceTab(id);

    if (!menuCapturePortHolds.value[id]) {
      clearMenuCaptureCardChromeState(savedRadioId);
      clearMenuCaptureStopSessionState(savedRadioId);
    }

    cards.value = cards.value.filter((entry) => entry.id !== id);

    if (focusedCardId.value === id) {
      focusedCardId.value = cards.value[0]?.id;
    }

    if (layoutUsesSplit(layout.value)) {
      let assignment = splitAssignment();

      if (assignment.leftId === id) {
        assignment = clearPane(assignment, 'left');
      }

      if (assignment.rightId === id) {
        assignment = clearPane(assignment, 'right');
      }

      applySplitAssignment(reconcileSplitAssignment(assignment, cards.value.map((card) => card.id)));
    }

    if (transferCardId.value === id) {
      transferCardId.value = undefined;
    }

    persist();
  }

  function setLayout(next: RadioBoardLayout): void {
    const wasSplit = layoutUsesSplit(layout.value);
    layout.value = next;

    if (layoutUsesSplit(next) && !wasSplit) {
      applySplitAssignment(
        initialSplitFromFocused(
          focusedCardId.value,
          cards.value.map((card) => card.id),
        ),
      );
    }

    persist();
  }

  function closeSplitPane(side: SplitPaneSide): void {
    const closingId = side === 'left' ? splitLeftId.value : splitRightId.value;

    if (closingId) {
      closeCard(closingId);
    }
  }

  function setCatPort(id: string, port: string | undefined): void {
    cards.value = cards.value.map((card) => {
      if (card.id !== id) {
        return card;
      }

      if (port === undefined) {
        const rest = { ...card };
        delete rest.catPort;
        return rest;
      }

      return { ...card, catPort: port };
    });
  }

  function beginTransfer(id: string | undefined): void {
    transferCardId.value = id;
  }

  function clearTransfer(): void {
    transferCardId.value = undefined;
  }

  function keyboardShortcutContext(): RadioBoardShortcutContext {
    return {
      cardIds: cards.value.map((card) => card.id),
      layout: layout.value,
      split: splitAssignment(),
      focusedCardId: focusedCardId.value,
    };
  }

  function applyOpenRadioActivationPlan(plan: OpenRadioActivationPlan): boolean {
    if (plan.kind === 'noop') {
      return false;
    }

    if (plan.focusSplitPane) {
      focusSplitPane(plan.focusSplitPane);
      return true;
    }

    if (plan.splitAssignment) {
      applySplitAssignment(plan.splitAssignment);
      focusedCardId.value = plan.cardId;
      persist();
      return true;
    }

    focusCard(plan.cardId);
    return true;
  }

  function jumpToOpenRadioBySidebarIndex(oneBasedIndex: number): boolean {
    return applyOpenRadioActivationPlan(planOpenRadioBySidebarIndex(keyboardShortcutContext(), oneBasedIndex));
  }

  function cycleOpenRadio(direction: 'next' | 'prev'): boolean {
    return applyOpenRadioActivationPlan(planOpenRadioCycle(keyboardShortcutContext(), direction));
  }

  return {
    cards,
    layout,
    focusedCardId,
    splitLeftId,
    splitRightId,
    splitFocus,
    transferCardId,
    openIds,
    hydrate,
    cardById,
    focusCard,
    focusSplitPane,
    selectCardFromSidebar,
    openCard,
    openGuestCard,
    ensureCard,
    promoteGuestCard,
    closeCard,
    closeSplitPane,
    setLayout,
    setCatPort,
    beginTransfer,
    clearTransfer,
    jumpToOpenRadioBySidebarIndex,
    cycleOpenRadio,
  };
}
