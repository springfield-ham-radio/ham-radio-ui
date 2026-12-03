import type { Ref } from 'vue';

import type { RadioTransferKind } from '~/utils/radio-transfer-progress';

export function useMenuCaptureStopSessionState() {
  const dialogOpen = useState('menu-capture-stop-dialog-open', () => false);
  const stopAfterTransfer = useState('menu-capture-stop-after-transfer', () => false);
  const openDialogWhenIdle = useState('menu-capture-stop-when-idle', () => false);

  return { dialogOpen, stopAfterTransfer, openDialogWhenIdle };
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