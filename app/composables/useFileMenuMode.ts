import type { FileMenuMode } from '~/utils/file-menu-mode';

/** Single source for the File → Open label and for routing File menu events. */
export function useFileMenuMode() {
  return useState<FileMenuMode>('file-menu-mode', () => 'memory');
}
