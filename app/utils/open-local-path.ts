import { isTauriRuntime } from '~/utils/radio-memory-file-io';

/** Parent directory of a filesystem path (macOS and Windows separators). */
export function parentDirectoryPath(filePath: string): string | undefined {
  const trimmed = filePath.trim();

  if (!trimmed) {
    return undefined;
  }

  const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));

  if (index <= 0) {
    return undefined;
  }

  return trimmed.slice(0, index);
}

/**
 * Highlight a file in Finder or Explorer (Tauri `revealItemInDir`, included in `opener:default`).
 * If the file cannot be revealed, opens the containing folder instead.
 */
export async function revealLocalPath(path: string): Promise<void> {
  const trimmed = path.trim();

  if (!trimmed || !isTauriRuntime()) {
    return;
  }

  const { revealItemInDir } = await import('@tauri-apps/plugin-opener');

  try {
    await revealItemInDir(trimmed);
    return;
  } catch (revealError) {
    const parent = parentDirectoryPath(trimmed);

    if (!parent) {
      throw revealError;
    }

    await revealItemInDir(parent);
  }
}

/**
 * Desktop-only helper for capture logs and install artifacts. Uses {@link revealLocalPath}
 * so we do not require `opener:allow-open-path` (not included in `opener:default`).
 */
export async function openExternalPath(path: string): Promise<void> {
  await revealLocalPath(path);
}