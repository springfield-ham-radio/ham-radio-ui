import { driverPageShortcutAction } from '~/utils/driver-page-shortcuts';
import { isOverlayOpenInDocument } from '~/utils/keyboard-typing-target';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

export default defineNuxtPlugin(() => {
  if (!import.meta.client || isTauriRuntime()) {
    return;
  }

  const router = useRouter();
  const { registered: driverActions } = useDriverEditorActions();

  function onKeydown(event: KeyboardEvent): void {
    if (router.currentRoute.value.path !== '/driver') {
      return;
    }

    const action = driverPageShortcutAction(event, { overlayOpen: isOverlayOpenInDocument() });

    if (!action || !driverActions.value) {
      return;
    }

    const handlers = {
      save: driverActions.value.save,
      'save-copy': driverActions.value.saveCopyAs,
      'open-file': driverActions.value.openDriverFile,
    } as const;

    event.preventDefault();
    void handlers[action]();
  }

  window.addEventListener('keydown', onKeydown);

  return () => {
    window.removeEventListener('keydown', onKeydown);
  };
});