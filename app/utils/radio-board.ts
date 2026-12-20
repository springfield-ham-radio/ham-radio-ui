import type { DropdownMenuItem } from '@nuxt/ui';

import type { SavedRadio } from './saved-radios';
import {
  focusAfterVisibilityChange,
  migrateSplitToVisibility,
  pruneHiddenIds,
  pruneSoloRestoreIds,
  reconcileHiddenIds,
  type RadioBoardArrangement,
} from './radio-board-visibility';

export const RADIO_BOARD_STORAGE_KEY = 'ham-radio-board';

export type { RadioBoardArrangement };

/** @deprecated Legacy layout field — migrated on read. */
export type RadioBoardLayout = 'single' | 'split';

/** A clone opened from Read from Radio, not stored under Preferences → Radios. */
export interface GuestRadio {
  name: string;
  manufacturer: string;
  model: string;
  baudRate?: number;
  serialPort: string;
}

export interface RadioBoardSettings {
  arrangement: RadioBoardArrangement;
  /** Saved-radio ids currently shown as cards, in display order. */
  openIds: string[];
  /** Card id (saved-radio id or guest clone id) that was focused last on the Radio page. */
  focusedId?: string;
  hiddenIds: string[];
  /** `null` = not soloed; `[]` = soloed from all-visible (persisted explicitly). */
  soloRestoreIds?: string[] | null;
}

export function defaultRadioBoardSettings(): RadioBoardSettings {
  return {
    arrangement: 'columns',
    openIds: [],
    focusedId: undefined,
    hiddenIds: [],
    soloRestoreIds: null,
  };
}

function uniqueOpenIds(raw: unknown): string[] {
  const openIds: string[] = [];
  const seen = new Set<string>();

  if (!Array.isArray(raw)) {
    return openIds;
  }

  for (const id of raw) {
    if (typeof id !== 'string') {
      continue;
    }

    const trimmed = id.trim();

    if (trimmed.length === 0 || seen.has(trimmed)) {
      continue;
    }

    seen.add(trimmed);
    openIds.push(trimmed);
  }

  return openIds;
}

function parseHiddenIds(raw: unknown, openIds: readonly string[]): string[] {
  const open = new Set(openIds);
  const hidden: string[] = [];
  const seen = new Set<string>();

  if (!Array.isArray(raw)) {
    return [];
  }

  for (const id of raw) {
    if (typeof id !== 'string') {
      continue;
    }

    const trimmed = id.trim();

    if (trimmed.length === 0 || !open.has(trimmed) || seen.has(trimmed)) {
      continue;
    }

    seen.add(trimmed);
    hidden.push(trimmed);
  }

  return hidden;
}

/**
 * Parse the radio-page layout and which radios are open.
 * Older saves used `layout: split` with split panes — migrated to hiddenIds.
 */
export function parseRadioBoardSettings(raw: string | null): RadioBoardSettings {
  if (!raw) {
    return defaultRadioBoardSettings();
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaultRadioBoardSettings();
    }

    const record = parsed as Record<string, unknown>;
    const openIds = uniqueOpenIds(record.openIds);
    const focusedId = typeof record.focusedId === 'string' ? record.focusedId.trim() : undefined;

    let arrangement: RadioBoardArrangement = 'columns';

    if (record.arrangement === 'grid' || record.arrangement === 'columns') {
      arrangement = record.arrangement;
    }

    let hiddenIds = parseHiddenIds(record.hiddenIds, openIds);
    let soloRestoreIds: string[] | null = null;

    if (Array.isArray(record.soloRestoreIds)) {
      soloRestoreIds = parseHiddenIds(record.soloRestoreIds, openIds);
    }

    const legacyLayout = record.layout;

    if (hiddenIds.length === 0 && (legacyLayout === 'split' || legacyLayout === 'tile')) {
      const splitLeftId = typeof record.splitLeftId === 'string' ? record.splitLeftId.trim() : undefined;
      const splitRightId = typeof record.splitRightId === 'string' ? record.splitRightId.trim() : undefined;
      hiddenIds = migrateSplitToVisibility(openIds, splitLeftId, splitRightId);
      arrangement = 'columns';
    }

    hiddenIds = reconcileHiddenIds(hiddenIds, openIds, focusedId);
    soloRestoreIds = pruneSoloRestoreIds(soloRestoreIds, openIds);

    return {
      arrangement,
      openIds,
      focusedId: focusedId && focusedId.length > 0 ? focusedId : undefined,
      hiddenIds,
      soloRestoreIds,
    };
  } catch {
    return defaultRadioBoardSettings();
  }
}

export function serializeRadioBoardSettings(settings: RadioBoardSettings): string {
  const payload: Record<string, unknown> = {
    arrangement: settings.arrangement,
    openIds: settings.openIds,
    hiddenIds: settings.hiddenIds,
  };

  if (settings.focusedId) {
    payload.focusedId = settings.focusedId;
  }

  if (settings.soloRestoreIds !== null && settings.soloRestoreIds !== undefined) {
    payload.soloRestoreIds = settings.soloRestoreIds;
  }

  return JSON.stringify(payload);
}

export function readRadioBoardSettings(): RadioBoardSettings {
  if (!import.meta.client) {
    return defaultRadioBoardSettings();
  }

  try {
    return parseRadioBoardSettings(localStorage.getItem(RADIO_BOARD_STORAGE_KEY));
  } catch {
    return defaultRadioBoardSettings();
  }
}

export function writeRadioBoardSettings(settings: RadioBoardSettings): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(RADIO_BOARD_STORAGE_KEY, serializeRadioBoardSettings(settings));
}

export function orderCardsByStoredOpenIds<T extends { id: string; savedRadioId?: string }>(
  cards: readonly T[],
  openSavedIds: readonly string[],
): T[] {
  const guests = cards.filter((card) => card.savedRadioId === undefined);
  const savedById = new Map(cards.filter((card) => card.savedRadioId).map((card) => [card.savedRadioId!, card]));
  const orderedSaved = openSavedIds.flatMap((id) => {
    const card = savedById.get(id);
    return card ? [card] : [];
  });

  return [...guests, ...orderedSaved];
}

/**
 * Drop cards whose saved radio was deleted, preserving order.
 */
export function reconcileOpenRadioIds(openIds: readonly string[], validIds: readonly string[]): string[] {
  const valid = new Set(validIds);
  return openIds.filter((id) => valid.has(id));
}

/**
 * Saved-radio ids to keep on the board. Guest clones are session-only.
 */
export function persistedBoardOpenIds(cards: readonly { id: string; savedRadioId?: string }[]): string[] {
  return cards.flatMap((card) => (card.savedRadioId ? [card.savedRadioId] : []));
}

/**
 * Restore saved radios onto the board without dropping guest clones already open.
 * Guests are created before the Radio page mounts (for example the Add to radio dev fixture).
 */
export function hydratedBoardCards<T extends { id: string; guest?: unknown }>(
  existing: readonly T[],
  openSavedIds: readonly string[],
): Array<T | { id: string; savedRadioId: string }> {
  const guests = existing.filter((card) => card.guest !== undefined);
  const guestIds = new Set(guests.map((card) => card.id));
  const saved = openSavedIds
    .filter((id) => !guestIds.has(id))
    .map((id) => ({ id, savedRadioId: id }));

  return [...guests, ...saved];
}

/** Keep the focused card when it is still on the board after hydration. */
export function focusedCardAfterHydrate(
  focusedId: string | undefined,
  cards: readonly { id: string }[],
  hiddenIds: readonly string[] = [],
): string | undefined {
  const cardIds = cards.map((card) => card.id);
  return (
    focusAfterVisibilityChange(focusedId, cardIds, hiddenIds) ??
    cards[0]?.id
  );
}

const newRadioMenuItem = (onNew: () => void): DropdownMenuItem => ({
  label: 'New radio…',
  icon: 'i-lucide-plus',
  onSelect: onNew,
});

/** Add radio menu groups: saved radios to open, then always "New radio…". */
export function addRadioMenuItems(options: {
  radios: readonly SavedRadio[];
  openSavedRadioIds: readonly string[];
  modelLabel: (radio: SavedRadio) => string;
  onOpen: (savedRadioId: string) => void;
  onNew: () => void;
}): DropdownMenuItem[][] {
  const { radios, openSavedRadioIds, modelLabel, onOpen, onNew } = options;
  const open = new Set(openSavedRadioIds);
  const newGroup: DropdownMenuItem[] = [newRadioMenuItem(onNew)];

  if (radios.length === 0) {
    return [newGroup];
  }

  const available = radios.filter((radio) => !open.has(radio.id));

  if (available.length === 0) {
    return [[{ label: 'Every saved radio is open', disabled: true }], newGroup];
  }

  return [
    available.map((radio) => ({
      label: radio.name,
      description: modelLabel(radio),
      onSelect: () => {
        onOpen(radio.id);
      },
    })),
    newGroup,
  ];
}
