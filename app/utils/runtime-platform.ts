import { platform } from '@tauri-apps/plugin-os';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

/** Best-effort host OS for UI hints; safe in SSR, tests, and non-Tauri browsers. */
export function runtimePlatform(): string | undefined {
  if (!import.meta.client || !isTauriRuntime()) {
    return undefined;
  }

  try {
    return platform();
  } catch {
    return undefined;
  }
}

/** True when shortcut hints should use macOS glyphs (⌘) instead of Ctrl. */
export function macKeyboardUi(): boolean {
  if (!import.meta.client) {
    return false;
  }

  return runtimePlatform() === 'macos' || (!isTauriRuntime() && navigator.platform.includes('Mac'));
}
