import { computed, type MaybeRefOrGetter, type Ref, toValue } from 'vue';

import type { RadioTransferKind } from '~/utils/radio-transfer-progress';

export function createKeyedBooleanRef(
  map: Ref<Record<string, boolean>>,
  key: MaybeRefOrGetter<string | undefined>,
): Ref<boolean> {
  return computed({
    get() {
      const id = toValue(key);
      return id ? Boolean(map.value[id]) : false;
    },
    set(value: boolean) {
      const id = toValue(key);

      if (!id) {
        return;
      }

      const next = { ...map.value };

      if (value) {
        next[id] = true;
      } else {
        delete next[id];
      }

      map.value = next;
    },
  });
}

function menuCaptureStopSessionMaps() {
  return {
    dialogOpenMap: useState<Record<string, boolean>>('menu-capture-stop-dialog-open', () => ({})),
    stopAfterTransferMap: useState<Record<string, boolean>>('menu-capture-stop-after-transfer', () => ({})),
    openDialogWhenIdleMap: useState<Record<string, boolean>>('menu-capture-stop-when-idle', () => ({})),
  };
}

export function useMenuCaptureStopSessionState(savedRadioId: MaybeRefOrGetter<string | undefined>) {
  const { dialogOpenMap, stopAfterTransferMap, openDialogWhenIdleMap } = menuCaptureStopSessionMaps();

  return {
    dialogOpen: createKeyedBooleanRef(dialogOpenMap, savedRadioId),
    stopAfterTransfer: createKeyedBooleanRef(stopAfterTransferMap, savedRadioId),
    openDialogWhenIdle: createKeyedBooleanRef(openDialogWhenIdleMap, savedRadioId),
  };
}

export function clearMenuCaptureStopSessionState(savedRadioId: string): void {
  const { dialogOpenMap, stopAfterTransferMap, openDialogWhenIdleMap } = menuCaptureStopSessionMaps();

  for (const map of [dialogOpenMap, stopAfterTransferMap, openDialogWhenIdleMap]) {
    if (!(savedRadioId in map.value)) {
      continue;
    }

    const next = { ...map.value };
    delete next[savedRadioId];
    map.value = next;
  }
}

/** When a menu-capture transfer is running, cancel or defer opening the stop dialog until it is safe. */
export function requestMenuCaptureStopSession(input: {
  captureBusy: boolean;
  progressOpen: boolean;
  progressKind: RadioTransferKind | undefined;
  cancelTransfer: () => void;
  dialogOpen: Ref<boolean>;
  stopAfterTransfer: Ref<boolean>;
  openDialogWhenIdle: Ref<boolean>;
}): void {
  const inFlightWrite = input.captureBusy && input.progressOpen && input.progressKind === 'write';

  if (inFlightWrite) {
    input.stopAfterTransfer.value = true;
    return;
  }

  if (input.captureBusy) {
    input.openDialogWhenIdle.value = true;
    input.cancelTransfer();
    return;
  }

  input.dialogOpen.value = true;
}

/** Opens the stop dialog when a canceled read/backup finishes. Call when `openDialogWhenIdle` is set and busy clears. */
export function openMenuCaptureStopDialogIfRequested(input: {
  wasBusy: boolean;
  captureBusy: boolean;
  openDialogWhenIdle: Ref<boolean>;
  dialogOpen: Ref<boolean>;
}): void {
  if (!input.wasBusy || input.captureBusy || !input.openDialogWhenIdle.value) {
    return;
  }

  input.openDialogWhenIdle.value = false;
  input.dialogOpen.value = true;
}

/** Opens the stop dialog after a deferred stop during a clone write. */
export function openMenuCaptureStopDialogAfterWrite(input: {
  stopAfterTransfer: Ref<boolean>;
  dialogOpen: Ref<boolean>;
}): void {
  if (!input.stopAfterTransfer.value) {
    return;
  }

  input.stopAfterTransfer.value = false;
  input.dialogOpen.value = true;
}

export type MenuCaptureStopDialogRadioChoice = 'leave' | 'restore';
export type MenuCaptureStopDialogImagesChoice = 'save' | 'discard';

export const MENU_CAPTURE_STOP_DIALOG_RADIO_ITEMS = [
  { label: 'Leave the radio as it is', value: 'leave' as const },
  { label: 'Restore the baseline first (write and verify)', value: 'restore' as const },
];

export const MENU_CAPTURE_STOP_DIALOG_IMAGES_ITEMS = [
  { label: 'Save a capture file to Downloads', value: 'save' as const },
  { label: 'Discard everything', value: 'discard' as const },
];

export type MenuCaptureStopDialogRunResult =
  | { ok: true }
  | { ok: false; reason: 'restore-failed' };

/** Restore (when chosen), then save or discard. Fails closed when restore does not verify. */
export async function runMenuCaptureStopDialogActions(input: {
  radio: MenuCaptureStopDialogRadioChoice;
  images: MenuCaptureStopDialogImagesChoice;
  restoreBaseline: () => Promise<{ verified: boolean }>;
  saveToDownloads: () => Promise<void>;
  discardEverything: () => Promise<void>;
}): Promise<MenuCaptureStopDialogRunResult> {
  if (input.radio === 'restore') {
    const restore = await input.restoreBaseline();

    if (!restore.verified) {
      return { ok: false, reason: 'restore-failed' };
    }
  }

  if (input.images === 'save') {
    await input.saveToDownloads();
  } else {
    await input.discardEverything();
  }

  return { ok: true };
}