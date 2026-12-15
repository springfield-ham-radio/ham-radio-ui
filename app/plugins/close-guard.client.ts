import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { shutdownAprsStationPersistence } from '~/utils/aprs-station-persist';
import { handleAppQuitRequested, handleWindowCloseRequested, registerBrowserBeforeUnload } from '~/utils/close-guard';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { unsavedMemoryCardNames } from '~/utils/unsaved-memory-guard';

export default defineNuxtPlugin(() => {
  const { cardMemoryUnsaved, anyMemoryUnsaved } = useRadio();
  const { cards } = useRadioBoard();
  const { radios } = useSavedRadios();
  const { confirmQuitUnsaved } = useUnsavedMemoryConfirm();

  function unsavedNames(): string[] {
    if (!anyMemoryUnsaved.value) {
      return [];
    }

    return unsavedMemoryCardNames(cards.value, radios.value, cardMemoryUnsaved);
  }

  registerBrowserBeforeUnload({
    isTauri: isTauriRuntime(),
    hasUnsaved: () => unsavedNames().length > 0,
  });

  void (async () => {
    try {
      const mainWindow = getCurrentWindow();

      await mainWindow.onCloseRequested(async (event) => {
        await shutdownAprsStationPersistence();
        await handleWindowCloseRequested({
          unsavedCardNames: unsavedNames(),
          event,
          confirmQuit: confirmQuitUnsaved,
          destroyWindow: () => mainWindow.destroy(),
        });
      });

      await listen('app-quit', () => {
        void shutdownAprsStationPersistence().then(() => handleAppQuitRequested({
          unsavedCardNames: unsavedNames(),
          confirmQuit: confirmQuitUnsaved,
          exitApp: async (code) => {
            const { exit } = await import('@tauri-apps/plugin-process');
            await exit(code);
          },
        }));
      });
    } catch {
      // Browser dev without the Tauri runtime.
    }
  })();
});
