import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { shutdownAprsStationPersistence } from '~/utils/aprs-station-persist';
import {
  confirmUnsavedQuit,
  handleAppQuitRequested,
  handleWindowCloseRequested,
  registerBrowserBeforeUnload,
  type UnsavedQuit,
} from '~/utils/close-guard';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { unsavedMemoryCardNames } from '~/utils/unsaved-memory-guard';

export default defineNuxtPlugin(() => {
  const { cardMemoryUnsaved, anyMemoryUnsaved } = useRadio();
  const { cards } = useRadioBoard();
  const { radios } = useSavedRadios();
  const { confirmQuitUnsaved } = useUnsavedMemoryConfirm();
  const { confirmDialog } = useConfirmDialog();
  const { draft, isDirty } = useDriverDraft();
  const { panels } = useDeveloperPanels();

  function unsavedNames(): string[] {
    if (!anyMemoryUnsaved.value) {
      return [];
    }

    return unsavedMemoryCardNames(cards.value, radios.value, cardMemoryUnsaved);
  }

  function driverQuitName(): string | undefined {
    if (!panels.value.driverDevelopment || !isDirty()) {
      return undefined;
    }

    return draft.value.name.trim() || draft.value.model.trim() || 'driver';
  }

  function quitHasUnsaved(): boolean {
    return unsavedNames().length > 0 || driverQuitName() !== undefined;
  }

  function confirmQuit(quit: UnsavedQuit): Promise<boolean> {
    return confirmUnsavedQuit(quit, { confirmMemoryQuit: confirmQuitUnsaved, confirmDialog });
  }

  registerBrowserBeforeUnload({
    isTauri: isTauriRuntime(),
    hasUnsaved: quitHasUnsaved,
  });

  void (async () => {
    try {
      const mainWindow = getCurrentWindow();

      await mainWindow.onCloseRequested(async (event) => {
        try {
          await shutdownAprsStationPersistence();
        } finally {
          await handleWindowCloseRequested({
            unsavedCardNames: unsavedNames(),
            driverName: driverQuitName(),
            event,
            confirmQuit,
            destroyWindow: () => mainWindow.destroy(),
          });
        }
      });

      await listen('app-quit', () => {
        void (async () => {
          try {
            await shutdownAprsStationPersistence();
          } finally {
            await handleAppQuitRequested({
              unsavedCardNames: unsavedNames(),
              driverName: driverQuitName(),
              confirmQuit,
              exitApp: async (code) => {
                const { exit } = await import('@tauri-apps/plugin-process');
                await exit(code);
              },
            });
          }
        })();
      });
    } catch {
      // Browser dev without the Tauri runtime.
    }
  })();
});
