/** Shown before a driver install that will unload open cards with unsaved memory edits. */
export const DRIVER_VERSION_CHANGE_UNSAVED_BODY =
  'Updating closes open radios using this driver. Unsaved edits will be lost.';

export function shouldUnloadAfterDriverVersionChange(previousVersion: string, nextVersion: string): boolean {
  return previousVersion !== nextVersion;
}