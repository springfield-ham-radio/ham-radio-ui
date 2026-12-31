import { isTauriRuntime } from '~/utils/radio-memory-file-io';

export const OPEN_MEMORY_MENU_LABEL = 'Open Memory...';
export const OPEN_DRIVER_MENU_LABEL = 'Open Driver...';

export async function setOpenMemoryMenuLabel(label: string): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }

  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('set_open_memory_menu_label', { label });
  } catch {
    // Older desktop builds may not expose the command yet.
  }
}