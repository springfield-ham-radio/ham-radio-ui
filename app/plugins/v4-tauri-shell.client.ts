import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { runImportExport } from '~/importExport/registry';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { openRadioPopoutWindow } from '~/utils/radio-popout-window';
import { parseBackupFileName } from '~/utils/radio-image-backup';
import { saveRadioImageBackup } from '~/utils/radio-image-backup-io';

function extensionFromPath(path: string): string {
  const base = path.replaceAll('\\', '/').split('/').pop() ?? path;
  const dot = base.lastIndexOf('.');

  if (dot < 0) {
    return '';
  }

  return base.slice(dot + 1).toLowerCase();
}

function fileNameFromPath(path: string): string {
  return path.replaceAll('\\', '/').split('/').pop() ?? path;
}

export default defineNuxtPlugin(() => {
  if (!import.meta.client || !isTauriRuntime()) {
    return;
  }

  const router = useRouter();
  const toast = useToast();

  async function handleDroppedPath(path: string): Promise<void> {
    const ext = extensionFromPath(path);
    const name = fileNameFromPath(path);

    if (ext === 'csv') {
      await router.push('/channels');
      const text = await invoke<string>('load_text_file', { path });
      await runImportExport(IMPORT_EXPORT_IDS.importChannelsCsv, {
        file: { name, text },
      });
      return;
    }

    if (ext === 'adi') {
      const text = await invoke<string>('load_text_file', { path });
      await router.push('/log');
      await useStationLog().importAdifFromText(text);
      return;
    }

    if (ext === 'json' || ext === 'img') {
      await router.push('/');

      if (ext === 'json') {
        const text = await invoke<string>('load_text_file', { path });
        await runImportExport(IMPORT_EXPORT_IDS.openMemory, {
          file: { name, text },
        });
        return;
      }

      const bytes = Uint8Array.from(await invoke<number[]>('load_binary_file', { path }));

      if (parseBackupFileName(name)) {
        await saveRadioImageBackup(name, bytes);
        await runImportExport(IMPORT_EXPORT_IDS.restoreRadioImage, {
          file: { name },
        });
        return;
      }

      await runImportExport(IMPORT_EXPORT_IDS.openMemory, {
        file: { name, bytes },
      });
    }
  }

  void (async () => {
    try {
      await listen('toggle-sidebar', () => {
        useShellSidebar().toggle();
      });

      await listen('pop-out-radio', () => {
        const { focusedCardId, cardById } = useRadioBoard();
        const { radios } = useSavedRadios();
        const cardId = focusedCardId.value;
        const card = cardById(cardId);
        const title =
          card?.guest?.name ?? radios.value.find((row) => row.id === card?.savedRadioId)?.name ?? 'Radio';

        if (!cardId) {
          void router.push('/');
          return;
        }

        void openRadioPopoutWindow(cardId, title);
      });

      await getCurrentWindow().onDragDropEvent((event) => {
        if (getCurrentWindow().label !== 'main') {
          return;
        }

        if (event.payload.type !== 'drop') {
          return;
        }

        const path = event.payload.paths[0];

        if (!path) {
          return;
        }

        void handleDroppedPath(path).catch((cause: unknown) => {
          const message = cause instanceof Error ? cause.message : 'Could not open the dropped file.';
          toast.add({
            title: 'Open failed',
            description: message,
            color: 'error',
            icon: 'i-lucide-circle-alert',
          });
        });
      });
    } catch {
      // Not running inside Tauri.
    }
  })();
});
