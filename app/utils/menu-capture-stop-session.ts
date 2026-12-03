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

export function useMenuCaptureStopSessionState(savedRadioId: MaybeRefOrGetter<string | undefined>) {
  const dialogOpenMap = useState<Record<string, boolean>>('menu-capture-stop-dialog-open', () => ({}));
  const stopAfterTransferMap = useState<Record<string, boolean>>('menu-capture-stop-after-transfer', () => ({}));
  const openDialogWhenIdleMap = useState<Record<string, boolean>>('menu-capture-stop-when-idle', () => ({}));

  return {
    dialogOpen: createKeyedBooleanRef(dialogOpenMap, savedRadioId),
    stopAfterTransfer: createKeyedBooleanRef(stopAfterTransferMap, savedRadioId),
    openDialogWhenIdle: createKeyedBooleanRef(openDialogWhenIdleMap, savedRadioId),
  };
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