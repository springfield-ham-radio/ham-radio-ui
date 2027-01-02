import { listen } from '@tauri-apps/api/event';
import { TIME_DISPLAY_CHANGED_EVENT, TIME_DISPLAY_STORAGE_KEY } from '~/utils/time-display';

export function installTimeDisplaySyncListener(onChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }

  const onStorage = (event: StorageEvent): void => {
    if (event.key !== TIME_DISPLAY_STORAGE_KEY && event.key !== null) {
      return;
    }

    onChange();
  };

  window.addEventListener('storage', onStorage);

  let unlisten: (() => void) | undefined;

  void listen(TIME_DISPLAY_CHANGED_EVENT, () => {
    onChange();
  })
    .then((stop) => {
      unlisten = stop;
    })
    .catch(() => undefined);

  return () => {
    window.removeEventListener('storage', onStorage);
    unlisten?.();
  };
}