<script setup lang="ts">
import {
  MENU_CAPTURE_STOP_DIALOG_IMAGES_ITEMS,
  MENU_CAPTURE_STOP_DIALOG_RADIO_ITEMS,
  openMenuCaptureStopDialogAfterWrite,
  openMenuCaptureStopDialogIfRequested,
  runMenuCaptureStopDialogActions,
  type MenuCaptureStopDialogImagesChoice,
  type MenuCaptureStopDialogRadioChoice,
  useMenuCaptureStopSessionState,
} from '~/utils/menu-capture-stop-session';

const toast = useToast();

const {
  captureBusy,
  savedRadio,
  restoreBaseline,
  exportCaptureToDownloads,
  discardSession,
  callsign,
  operatorNotes,
  firmware,
  resetWizardAfterStop,
} = useMenuCapture();

const savedRadioId = computed(() => savedRadio.value?.id);
const {
  dialogOpen: stopDialogOpen,
  stopAfterTransfer,
  openDialogWhenIdle,
} = useMenuCaptureStopSessionState(savedRadioId);

const stopDialogRadioChoice = ref<MenuCaptureStopDialogRadioChoice>('leave');
const stopDialogImagesChoice = ref<MenuCaptureStopDialogImagesChoice>('save');
const stopDialogError = ref('');
const stopSessionConfirming = ref(false);

const stopDialogConfirmColor = computed(() => (stopDialogImagesChoice.value === 'discard' ? 'error' : 'primary'));

watch(stopDialogOpen, (open) => {
  if (open) {
    stopDialogRadioChoice.value = 'leave';
    stopDialogImagesChoice.value = 'save';
    stopDialogError.value = '';
  }
});

watch(captureBusy, (busy, wasBusy) => {
  openMenuCaptureStopDialogIfRequested({
    wasBusy: Boolean(wasBusy),
    captureBusy: busy,
    openDialogWhenIdle,
    dialogOpen: stopDialogOpen,
  });

  if (!wasBusy || busy || !stopDialogOpen.value) {
    return;
  }

  openMenuCaptureStopDialogAfterWrite({ stopAfterTransfer, dialogOpen: stopDialogOpen });
});

async function discardStopSession(): Promise<void> {
  await discardSession();
  resetWizardAfterStop();
}

async function saveStopSessionToDownloads(): Promise<void> {
  const path = await exportCaptureToDownloads({
    callsign: callsign.value,
    notes: operatorNotes.value,
    firmware: firmware.value.trim() || null,
  });

  resetWizardAfterStop();
  toast.add({
    title: 'Capture saved to Downloads',
    description: path,
    color: 'success',
    icon: 'i-lucide-circle-check',
  });
}

async function onStopDialogConfirm(): Promise<void> {
  stopSessionConfirming.value = true;
  stopDialogError.value = '';

  try {
    const result = await runMenuCaptureStopDialogActions({
      radio: stopDialogRadioChoice.value,
      images: stopDialogImagesChoice.value,
      restoreBaseline,
      saveToDownloads: saveStopSessionToDownloads,
      discardEverything: discardStopSession,
    });

    if (!result.ok) {
      stopDialogError.value =
        'Could not restore and verify the baseline. Check the cable and programming port, or choose Leave the radio as it is.';
      return;
    }

    stopDialogOpen.value = false;
  } catch (cause) {
    stopDialogError.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    stopSessionConfirming.value = false;
    openMenuCaptureStopDialogAfterWrite({ stopAfterTransfer, dialogOpen: stopDialogOpen });
  }
}
</script>

<template>
  <UModal v-model:open="stopDialogOpen" :ui="{ content: 'sm:max-w-lg' }">
    <template #content>
      <div class="space-y-4 p-4">
        <h3 class="text-base font-semibold text-highlighted">Stop menu capture session?</h3>
        <p class="text-sm text-muted">
          This ends the menu capture session. Nothing is written to the radio unless you choose to restore the baseline
          first.
        </p>
        <UFormField label="Radio">
          <URadioGroup
            v-model="stopDialogRadioChoice"
            :items="MENU_CAPTURE_STOP_DIALOG_RADIO_ITEMS"
            :disabled="stopSessionConfirming"
          />
        </UFormField>
        <UFormField label="Images">
          <URadioGroup
            v-model="stopDialogImagesChoice"
            :items="MENU_CAPTURE_STOP_DIALOG_IMAGES_ITEMS"
            :disabled="stopSessionConfirming"
          />
        </UFormField>
        <UAlert
          v-if="stopDialogError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :description="stopDialogError"
        />
        <div class="flex w-full justify-end gap-2">
          <UButton
            label="Cancel"
            color="neutral"
            variant="ghost"
            :disabled="stopSessionConfirming"
            @click="stopDialogOpen = false"
          />
          <UButton
            label="Stop session"
            :color="stopDialogConfirmColor"
            :loading="stopSessionConfirming"
            @click="onStopDialogConfirm"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
