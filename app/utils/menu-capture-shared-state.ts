import { computed, type MaybeRefOrGetter, toValue } from 'vue';

import type { MenuCaptureSessionState } from '~/utils/menu-capture';

interface MenuCaptureWizardExportDraft {
  callsign: string;
  operatorNotes: string;
  firmware: string;
}

export function menuCaptureSessionsBySavedRadioIdState() {
  return useState<Record<string, MenuCaptureSessionState | undefined>>(
    'menu-capture-sessions-by-saved-radio',
    () => ({}),
  );
}

export function menuCaptureWizardExportDraftsState() {
  return useState<Record<string, MenuCaptureWizardExportDraft>>('menu-capture-wizard-export-drafts', () => ({}));
}

/** Side-effect-free: whether a persisted in-memory session exists for this saved radio (for card chrome). */
export function useMenuCaptureSessionVisible(savedRadioId: MaybeRefOrGetter<string | undefined>) {
  const menuCaptureSessionsBySavedRadioId = menuCaptureSessionsBySavedRadioIdState();

  return computed(() => {
    const id = toValue(savedRadioId);

    return id ? Boolean(menuCaptureSessionsBySavedRadioId.value[id]) : false;
  });
}

/** Drops in-memory session and wizard export draft when a card closes (not while port hold is active). */
export function clearMenuCaptureCardChromeState(savedRadioId: string): void {
  const sessions = menuCaptureSessionsBySavedRadioIdState();

  if (savedRadioId in sessions.value) {
    const nextSessions = { ...sessions.value };
    delete nextSessions[savedRadioId];
    sessions.value = nextSessions;
  }

  const drafts = menuCaptureWizardExportDraftsState();

  if (savedRadioId in drafts.value) {
    const nextDrafts = { ...drafts.value };
    delete nextDrafts[savedRadioId];
    drafts.value = nextDrafts;
  }
}
