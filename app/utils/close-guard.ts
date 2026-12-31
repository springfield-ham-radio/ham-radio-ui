import type { ConfirmDialogOptions } from '~/composables/useConfirmDialog';
import { quitUnsavedMemoryDescription } from '~/utils/unsaved-memory-guard';

export interface CloseRequestedEvent {
  preventDefault: () => void;
}

export interface UnsavedQuit {
  cardNames: string[];
  /** Set only when the Driver editor has unsaved changes. */
  driverName?: string;
}

export function quitUnsavedDescription({ cardNames, driverName }: UnsavedQuit): string {
  return [
    quitUnsavedMemoryDescription(cardNames),
    driverName ? `The driver ${driverName} in the Driver editor has unsaved changes.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Memory-only quits keep the memory modal; any quit with a dirty driver uses one ConfirmDialog. */
export async function confirmUnsavedQuit(
  quit: UnsavedQuit,
  dialogs: {
    confirmMemoryQuit: (cardNames: string[]) => Promise<boolean>;
    confirmDialog: (options: ConfirmDialogOptions) => Promise<string>;
  },
): Promise<boolean> {
  if (!quit.driverName) {
    return dialogs.confirmMemoryQuit(quit.cardNames);
  }

  const action = await dialogs.confirmDialog({
    title: 'Quit and discard unsaved changes?',
    description: quitUnsavedDescription(quit),
    actions: [{ id: 'quit', label: 'Discard and quit', color: 'error' }],
    initialFocus: 'cancel',
  });

  return action === 'quit';
}

export function registerBrowserBeforeUnload(options: {
  isTauri: boolean;
  hasUnsaved: () => boolean;
  addListener?: typeof window.addEventListener;
}): void {
  if (options.isTauri) {
    return;
  }

  const addListener = options.addListener ?? window.addEventListener.bind(window);

  addListener('beforeunload', (event: BeforeUnloadEvent) => {
    if (!options.hasUnsaved()) {
      return;
    }

    event.preventDefault();
    event.returnValue = '';
  });
}

function quitFrom(options: { unsavedCardNames: string[]; driverName?: string }): UnsavedQuit | undefined {
  return options.unsavedCardNames.length > 0 || options.driverName
    ? { cardNames: options.unsavedCardNames, driverName: options.driverName }
    : undefined;
}

export async function handleWindowCloseRequested(options: {
  unsavedCardNames: string[];
  driverName?: string;
  event: CloseRequestedEvent;
  confirmQuit: (quit: UnsavedQuit) => Promise<boolean>;
  destroyWindow: () => Promise<void>;
}): Promise<void> {
  const quit = quitFrom(options);

  if (!quit) {
    return;
  }

  options.event.preventDefault();

  if (await options.confirmQuit(quit)) {
    await options.destroyWindow();
  }
}

export async function handleAppQuitRequested(options: {
  unsavedCardNames: string[];
  driverName?: string;
  confirmQuit: (quit: UnsavedQuit) => Promise<boolean>;
  exitApp: (code: number) => Promise<void>;
}): Promise<void> {
  const quit = quitFrom(options);

  if (!quit || (await options.confirmQuit(quit))) {
    await options.exitApp(0);
  }
}
