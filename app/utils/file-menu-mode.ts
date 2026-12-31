import { isTauriRuntime } from '~/utils/radio-memory-file-io';

/** Which document File → Open, Save, and Save As act on. Rust owns the matching menu labels. */
export type FileMenuMode = 'memory' | 'driver';

export function fileMenuModeForPath(path: string): FileMenuMode {
  return path === '/driver' ? 'driver' : 'memory';
}

export async function applyFileMenuLabel(mode: FileMenuMode): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }

  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('set_open_memory_menu_label', { mode });
  } catch {
    // Older desktop builds may not expose the command yet.
  }
}
