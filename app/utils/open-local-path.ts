import { isTauriRuntime } from '~/utils/radio-memory-file-io';

/** Open a local file with the system default application (desktop only). */
export async function openExternalPath(path: string): Promise<void> {
  const trimmed = path.trim();

  if (!trimmed) {
    return;
  }

  if (!isTauriRuntime()) {
    return;
  }

  const { openPath } = await import('@tauri-apps/plugin-opener');
  await openPath(trimmed);
}