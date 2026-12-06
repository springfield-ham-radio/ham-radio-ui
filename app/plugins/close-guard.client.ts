import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { unsavedMemoryCardNames } from '~/utils/unsaved-memory-guard';

export default defineNuxtPlugin(() => {
  const { sessions } = useRadio();
  const { cards } = useRadioBoard();
  const { radios } = useSavedRadios();
  const { confirmQuitUnsaved } = useUnsavedMemoryConfirm();

  function currentUnsavedCardNames(): string[] {
    return unsavedMemoryCardNames(sessions.value, cards.value, radios.value);
  }

  async function authorizeAppExit(): Promise<void> {
    await invoke('finish_app_exit');
  }

  async function discardUnsavedAndExit(): Promise<void> {
    const names = currentUnsavedCardNames();

    if (names.length === 0) {
      await authorizeAppExit();
      return;
    }

    if (await confirmQuitUnsaved(names)) {
      await authorizeAppExit();
    }
  }

  window.addEventListener('beforeunload', (event) => {
    if (currentUnsavedCardNames().length > 0) {
      event.preventDefault();
    }
  });

  void (async () => {
    try {
      const mainWindow = getCurrentWindow();

      await mainWindow.onCloseRequested(async (event) => {
        const names = currentUnsavedCardNames();

        if (names.length === 0) {
          return;
        }

        event.preventDefault();

        if (await confirmQuitUnsaved(names)) {
          await mainWindow.destroy();
        }
      });

      await listen('app-quit-requested', () => {
        void discardUnsavedAndExit();
      });
    } catch {
      // Browser dev without the Tauri runtime.
    }
  })();
});
