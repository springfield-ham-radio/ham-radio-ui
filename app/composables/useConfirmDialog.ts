export interface ConfirmDialogDetail {
  name: string;
  meta?: string;
}

export interface ConfirmDialogAction {
  id: string;
  label: string;
  color?: 'primary' | 'error' | 'neutral' | 'warning';
}

export interface ConfirmDialogError {
  title: string;
  message: string;
}

export interface ConfirmDialogOptions {
  title: string;
  description?: string;
  detail?: ConfirmDialogDetail;
  error?: ConfirmDialogError;
  actions: ConfirmDialogAction[];
  /** Action id, or `'cancel'`, that gets initial focus. Default: the last action. */
  initialFocus?: string;
  cancelLabel?: string;
}

interface PendingConfirmDialog extends ConfirmDialogOptions {
  resolve: (actionId: string) => void;
}

export function useConfirmDialog() {
  const pending = useState<PendingConfirmDialog | undefined>('confirm-dialog-pending', () => undefined);

  function confirmDialog(options: ConfirmDialogOptions): Promise<string> {
    pending.value?.resolve('cancel');

    return new Promise((resolve) => {
      pending.value = { ...options, resolve };
    });
  }

  function cancel(): void {
    pending.value?.resolve('cancel');
    pending.value = undefined;
  }

  function choose(actionId: string): void {
    pending.value?.resolve(actionId);
    pending.value = undefined;
  }

  return { pending, confirmDialog, cancel, choose };
}
