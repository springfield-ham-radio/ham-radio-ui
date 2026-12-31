import { isTauriRuntime } from '~/utils/radio-memory-file-io';

/** Which document File → Open, Save, and Save As act on. Rust owns the matching menu labels. */
export type FileMenuMode = 'memory' | 'driver';

export function fileMenuModeForPath(path: string): FileMenuMode {
  return path === '/driver' ? 'driver' : 'memory';
}

let labelUpdate: Promise<void> = Promise.resolve();

/** Serialize native label updates so a slow startup reset cannot finish after a later mode. */
export async function applyFileMenuLabel(mode: FileMenuMode): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }

  labelUpdate = labelUpdate.then(async () => {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('set_open_memory_menu_label', { mode });
    } catch (cause) {
      console.error('Failed to set File menu label', cause);
    }
  });

  await labelUpdate;
}
