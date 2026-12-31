import { quitUnsavedDescription } from '~/utils/close-guard';

interface PendingUnsavedMemoryConfirm {
  title: string;
  description: string;
  resolve: (discarded: boolean) => void;
  discardLabel: string;
}

export function useUnsavedMemoryConfirm() {
  const pending = useState<PendingUnsavedMemoryConfirm | undefined>(
    'unsaved-memory-confirm-pending',
    () => undefined,
  );

  function ask(title: string, description: string, discardLabel = 'Discard'): Promise<boolean> {
    pending.value?.resolve(false);

    return new Promise((resolve) => {
      pending.value = { title, description, resolve, discardLabel };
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

  function confirmQuitUnsaved(input: { cardNames: string[]; driverName?: string }): Promise<boolean> {
    if (input.driverName) {
      return ask(
        'Quit and discard unsaved changes?',
        quitUnsavedDescription(input.cardNames, input.driverName),
        'Discard and quit',
      );
    }

    return ask('Quit and discard unsaved changes?', quitUnsavedDescription(input.cardNames));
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