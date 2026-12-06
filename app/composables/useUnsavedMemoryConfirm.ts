import { quitUnsavedMemoryDescription } from '~/utils/unsaved-memory-guard';

interface PendingUnsavedMemoryConfirm {
  title: string;
  description: string;
  resolve: (discarded: boolean) => void;
}

export function useUnsavedMemoryConfirm() {
  const pending = useState<PendingUnsavedMemoryConfirm | undefined>(
    'unsaved-memory-confirm-pending',
    () => undefined,
  );

  function ask(title: string, description: string): Promise<boolean> {
    pending.value?.resolve(false);

    return new Promise((resolve) => {
      pending.value = { title, description, resolve };
    });
  }

  function cancel(): void {
    pending.value?.resolve(false);
    pending.value = undefined;
  }

  function discard(): void {
    pending.value?.resolve(true);
    pending.value = undefined;
  }

  function confirmCloseDiscard(): Promise<boolean> {
    return ask('Close and discard unsaved changes?', '');
  }

  function confirmReplaceUnsaved(): Promise<boolean> {
    return ask('Replace unsaved changes?', '');
  }

  function confirmQuitUnsaved(cardNames: string[]): Promise<boolean> {
    return ask('Quit and discard unsaved changes?', quitUnsavedMemoryDescription(cardNames));
  }

  return {
    pending,
    cancel,
    discard,
    confirmCloseDiscard,
    confirmReplaceUnsaved,
    confirmQuitUnsaved,
  };
}

