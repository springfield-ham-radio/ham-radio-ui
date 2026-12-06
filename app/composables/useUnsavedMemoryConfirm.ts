import { quitUnsavedMemoryDescription } from '~/utils/unsaved-memory-guard';

interface PendingUnsavedMemoryConfirm {
  title: string;
  description: string;
  discardLabel: string;
  resolve: (discarded: boolean) => void;
}

export function useUnsavedMemoryConfirm() {
  const pending = useState<PendingUnsavedMemoryConfirm | undefined>(
    'unsaved-memory-confirm-pending',
    () => undefined,
  );

  const open = computed(() => pending.value !== undefined);

  function ask(title: string, description: string, discardLabel = 'Discard'): Promise<boolean> {
    return new Promise((resolve) => {
      pending.value = { title, description, discardLabel, resolve };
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
    open,
    cancel,
    discard,
    confirmCloseDiscard,
    confirmReplaceUnsaved,
    confirmQuitUnsaved,
    ask,
  };
}
