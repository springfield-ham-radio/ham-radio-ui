import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { runImportExport } from '~/importExport/registry';
import { showRadioImageBackups } from '~/utils/radio-image-backup-io';
import { CHANNEL_PRINT_ERROR_EVENT } from '~/utils/channel-print-window';
import { ZOOM_BY_COMMAND, wheelZoomMultiplier, zoomCommandForKey } from '~/utils/zoom';
import { togglePreferences } from '~/utils/preferences-toggle';

export default defineNuxtPlugin(() => {
  const router = useRouter();
  const toast = useToast();
  const { requestPrintFromMenu } = useChannelPrint();
  const { checkForUpdate } = useAppUpdater();

  void (async () => {
    try {
      await listen('open-preferences', () => {
        togglePreferences(router, router.currentRoute.value);
      });
      await listen('check-for-updates', () => {
        void checkForUpdate('manual');
      });
      await listen('open-whats-new', () => {
        void router.push('/whats-new');
      });
      await listen('open-memory', () => {
        void router.push('/');
        void runImportExport(IMPORT_EXPORT_IDS.openMemory);
      });
      await listen('save-memory', () => {
        void runImportExport(IMPORT_EXPORT_IDS.saveMemory);
      });
      await listen('save-memory-as', () => {
        void runImportExport(IMPORT_EXPORT_IDS.saveMemoryAs);
      });
      await listen('read-from-radio', () => {
        void router.push('/');
        void runImportExport(IMPORT_EXPORT_IDS.readFromRadio);
      });
      await listen('write-to-radio', () => {
        void router.push('/');
        void runImportExport(IMPORT_EXPORT_IDS.writeToRadio);
      });
      await listen<{ message: string }>(CHANNEL_PRINT_ERROR_EVENT, (event) => {
        if (getCurrentWindow().label !== 'main') {
          return;
        }

        const message = event.payload?.message?.trim() || 'Could not open the system print dialog.';

        toast.add({
          title: 'Print failed',
          description: message,
          color: 'error',
          icon: 'i-lucide-circle-alert',
        });
      });
      await listen('print-channels', () => {
        if (getCurrentWindow().label !== 'main') {
          return;
        }

        requestPrintFromMenu(router.currentRoute.value.path);
      });
      await listen('show-backups', () => {
        void showRadioImageBackups().catch((cause: unknown) => {
          const message = cause instanceof Error ? cause.message : 'Failed to open the backup folder';
          toast.add({
            title: 'Could not open backups',
            description: message,
            color: 'error',
            icon: 'i-lucide-circle-alert',
          });
        });
      });
      window.addEventListener('keydown', (event) => {
        const command = zoomCommandForKey(event);
        if (!command) {
          return;
        }

        event.preventDefault();
        void invoke(command);
      });
      window.addEventListener(
        'wheel',
        (event) => {
          if (!event.ctrlKey || event.deltaY === 0) {
            return;
          }

          event.preventDefault();
          void invoke(ZOOM_BY_COMMAND, { multiplier: wheelZoomMultiplier(event.deltaY) });
        },
        { passive: false },
      );
    } catch {
      // Running in a browser without the Tauri runtime.
    }
  })();
});
