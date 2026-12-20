import { clearMenuCaptureCardChromeState } from '~/utils/menu-capture-shared-state';
import { useRadioWorkspaceTab } from '~/composables/useRadioWorkspaceTab';
import { clearMenuCaptureStopSessionState } from '~/utils/menu-capture-stop-session';
import { landingFixtureActiveOnClient } from '~/utils/landing-fixture-guard';
import {
  planOpenRadioBySidebarIndex,
  planOpenRadioCycle,
  type OpenRadioActivationPlan,
  type RadioBoardShortcutContext,
} from '~/utils/radio-board-open-shortcuts';
import { moveCardIdInOrder, reorderCardIds } from '~/utils/radio-board-reorder';
import type { RadioBoardArrangement } from '~/utils/radio-board-visibility';
import { arrangementToggleDisabledGrid } from '~/utils/radio-board-workspace';
import {
  canHideCard,
  focusAfterVisibilityChange,
  isCardVisible,
  pruneHiddenIds,
  pruneSoloRestoreIds,
  reconcileHiddenIds,
  soloEyeToggle,
  toggleCardHidden,
  unhideCard,
  visibleCardIds,
  visiblePaneCount,
} from '~/utils/radio-board-visibility';
import {
  focusedCardAfterHydrate,
  hydratedBoardCards,
  orderCardsByStoredOpenIds,
  persistedBoardOpenIds,
  readRadioBoardSettings,
  reconcileOpenRadioIds,
  writeRadioBoardSettings,
  type GuestRadio,
} from '~/utils/radio-board';

export interface RadioBoardCard {
  id: string;
  savedRadioId?: string;
  guest?: GuestRadio;
  catPort?: string;
}

export function useRadioBoard() {
  const { clearRadioWorkspaceTab } = useRadioWorkspaceTab();
  const menuCapturePortHolds = useState<Record<string, string>>('menu-capture-port-holds', () => ({}));
  const cards = useState<RadioBoardCard[]>('radio-board-cards', () => []);
  const arrangement = useState<RadioBoardArrangement>('radio-board-arrangement', () => 'columns');
  const hiddenIds = useState<string[]>('radio-board-hidden-ids', () => []);
  const soloRestoreIds = useState<string[] | undefined>('radio-board-solo-restore', () => undefined);
  const focusedCardId = useState<string | undefined>('radio-board-focus', () => undefined);
  const transferCardId = useState<string | undefined>('radio-transfer-card', () => undefined);
  const hydrated = useState('radio-board-hydrated', () => false);
  const scrollCardIntoViewId = useState<string | undefined>('radio-board-scroll-into-view', () => undefined);

  const openIds = computed(() => persistedBoardOpenIds(cards.value));
  const cardIds = computed(() => cards.value.map((card) => card.id));
  const visibleIds = computed(() => visibleCardIds(cardIds.value, hiddenIds.value));
  const visibleCount = computed(() => visiblePaneCount(cardIds.value, hiddenIds.value));

  function syncFocusToVisible(): void {
    focusedCardId.value = focusAfterVisibilityChange(
      focusedCardId.value,
      cardIds.value,
      hiddenIds.value,
    );
  }

  function persist(): void {
    if (landingFixtureActiveOnClient()) {
      return;
    }

    writeRadioBoardSettings({
      arrangement: arrangement.value,
      openIds: openIds.value,
      focusedId: focusedCardId.value,
      hiddenIds: hiddenIds.value,
      soloRestoreIds: soloRestoreIds.value,
    });
  }

  function hydrate(validIds: readonly string[]): void {
    if (!import.meta.client || hydrated.value) {
      return;
    }

    const stored = readRadioBoardSettings();
    const open = reconcileOpenRadioIds(stored.openIds, validIds);
    const nextCards = hydratedBoardCards(cards.value, open);
    cards.value = orderCardsByStoredOpenIds(nextCards, open);
    arrangement.value = stored.arrangement;
    hiddenIds.value = reconcileHiddenIds(stored.hiddenIds, cards.value.map((card) => card.id), stored.focusedId);
    soloRestoreIds.value = pruneSoloRestoreIds(stored.soloRestoreIds, cards.value.map((card) => card.id));
    focusedCardId.value = focusedCardAfterHydrate(stored.focusedId, cards.value, hiddenIds.value);
    syncFocusToVisible();
    hydrated.value = true;
  }

  function cardById(id: string | undefined): RadioBoardCard | undefined {
    if (!id) {
      return undefined;
    }

    return cards.value.find((card) => card.id === id);
  }

  function isVisible(id: string): boolean {
    return isCardVisible(id, hiddenIds.value);
  }

  function focusCard(id: string, options?: { scrollIntoView?: boolean }): void {
    if (!cards.value.some((card) => card.id === id)) {
      return;
    }

    let nextHidden = hiddenIds.value;

    if (!isCardVisible(id, nextHidden)) {
      nextHidden = unhideCard(id, nextHidden);
      hiddenIds.value = nextHidden;
    }

    focusedCardId.value = id;

    if (options?.scrollIntoView) {
      scrollCardIntoViewId.value = id;
    }

    persist();
  }

  function selectCardFromSidebar(id: string): void {
    if (!cards.value.some((card) => card.id === id)) {
      openCard(id);
      return;
    }

    focusCard(id, { scrollIntoView: true });
  }

  function setArrangement(next: RadioBoardArrangement): void {
    if (next === 'grid' && arrangementToggleDisabledGrid(visibleCount.value)) {
      return;
    }

    arrangement.value = next;
    persist();
  }

  function setCardHidden(id: string, hidden: boolean): void {
    if (hidden) {
      if (!canHideCard(id, cardIds.value, hiddenIds.value)) {
        return;
      }

      hiddenIds.value = toggleCardHidden(id, cardIds.value, hiddenIds.value);
    } else {
      hiddenIds.value = unhideCard(id, hiddenIds.value);
    }

    soloRestoreIds.value = undefined;
    syncFocusToVisible();
    persist();
  }

  function toggleCardVisibility(id: string): void {
    const visible = isCardVisible(id, hiddenIds.value);
    setCardHidden(id, visible);
  }

  function soloCard(id: string): void {
    const result = soloEyeToggle(id, cardIds.value, hiddenIds.value, soloRestoreIds.value);
    hiddenIds.value = result.hiddenIds;
    soloRestoreIds.value = result.soloRestoreIds;
    syncFocusToVisible();
    focusedCardId.value = id;
    persist();
  }

  function openCard(savedRadioId: string): void {
    const existing = cards.value.find((card) => card.savedRadioId === savedRadioId);

    if (existing) {
      selectCardFromSidebar(existing.id);
      return;
    }

    cards.value = [...cards.value, { id: savedRadioId, savedRadioId }];
    hiddenIds.value = unhideCard(savedRadioId, hiddenIds.value);
    focusedCardId.value = savedRadioId;
    persist();
  }

  function ensureCard(card: RadioBoardCard): void {
    if (cardById(card.id)) {
      return;
    }

    cards.value = [...cards.value, card];
    hiddenIds.value = unhideCard(card.id, hiddenIds.value);
    focusedCardId.value = card.id;
    persist();
  }

  function openGuestCard(guest: GuestRadio): string {
    const id = crypto.randomUUID();
    cards.value = [...cards.value, { id, guest }];
    hiddenIds.value = unhideCard(id, hiddenIds.value);
    focusedCardId.value = id;
    persist();
    return id;
  }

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
    const remainingIds = cardIds.value;
    hiddenIds.value = reconcileHiddenIds(pruneHiddenIds(hiddenIds.value, remainingIds), remainingIds, focusedCardId.value);
    soloRestoreIds.value = pruneSoloRestoreIds(soloRestoreIds.value, remainingIds);

    if (focusedCardId.value === id) {
      syncFocusToVisible();
    }

    if (transferCardId.value === id) {
      transferCardId.value = undefined;
    }

    if (arrangement.value === 'grid' && arrangementToggleDisabledGrid(visibleCount.value)) {
      arrangement.value = 'columns';
    }

    persist();
  }

  function setCardOrder(nextIds: string[]): void {
    const byId = new Map(cards.value.map((card) => [card.id, card]));
    const reordered = nextIds.flatMap((id) => {
      const card = byId.get(id);
      return card ? [card] : [];
    });
    const trailing = cards.value.filter((card) => !nextIds.includes(card.id));
    cards.value = [...reordered, ...trailing];
    persist();
  }

  function reorderCards(draggedId: string, targetId: string, placeAfter: boolean): void {
    const next = reorderCardIds(cardIds.value, draggedId, targetId, placeAfter);

    if (next) {
      setCardOrder(next);
    }
  }

  function moveCardInSidebarOrder(cardId: string, direction: 'up' | 'down'): void {
    const next = moveCardIdInOrder(cardIds.value, cardId, direction);

    if (next) {
      setCardOrder(next);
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

  function clearScrollIntoViewRequest(): void {
    scrollCardIntoViewId.value = undefined;
  }

  function keyboardShortcutContext(): RadioBoardShortcutContext {
    return {
      cardIds: cardIds.value,
      hiddenIds: hiddenIds.value,
      focusedCardId: focusedCardId.value,
    };
  }

  function applyOpenRadioActivationPlan(plan: OpenRadioActivationPlan): boolean {
    if (plan.kind === 'noop') {
      return false;
    }

    if (plan.hiddenIds) {
      hiddenIds.value = plan.hiddenIds;
    }

    focusedCardId.value = focusAfterVisibilityChange(plan.focusedCardId, cardIds.value, hiddenIds.value);

    if (plan.scrollIntoView) {
      scrollCardIntoViewId.value = plan.cardId;
    }

    persist();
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
    arrangement,
    hiddenIds,
    soloRestoreIds,
    focusedCardId,
    scrollCardIntoViewId,
    transferCardId,
    openIds,
    visibleIds,
    visibleCount,
    hydrated,
    hydrate,
    cardById,
    isVisible,
    focusCard,
    selectCardFromSidebar,
    setArrangement,
    toggleCardVisibility,
    setCardHidden,
    soloCard,
    openCard,
    openGuestCard,
    ensureCard,
    promoteGuestCard,
    closeCard,
    reorderCards,
    moveCardInSidebarOrder,
    setCatPort,
    beginTransfer,
    clearTransfer,
    clearScrollIntoViewRequest,
    jumpToOpenRadioBySidebarIndex,
    cycleOpenRadio,
  };
}
