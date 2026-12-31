import { quitUnsavedMemoryDescription } from '~/utils/unsaved-memory-guard';

export interface CloseRequestedEvent {
  preventDefault: () => void;
}

export function quitUnsavedDescription(cardNames: string[], driverName?: string): string {
  const parts: string[] = [];
  const memory = quitUnsavedMemoryDescription(cardNames);

  if (memory) {
    parts.push(memory);
  }

  if (driverName) {
    parts.push(`The driver ${driverName} in the Driver editor has unsaved changes.`);
  }

  return parts.join(' ');
}

export function hasQuitUnsavedChanges(cardNames: string[], driverDirty: boolean): boolean {
  return cardNames.length > 0 || driverDirty;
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

export async function handleWindowCloseRequested(options: {
  unsavedCardNames: string[];
  driverName?: string;
  event: CloseRequestedEvent;
  confirmQuit: (input: { cardNames: string[]; driverName?: string }) => Promise<boolean>;
  destroyWindow: () => Promise<void>;
}): Promise<void> {
  const dirty = hasQuitUnsavedChanges(options.unsavedCardNames, Boolean(options.driverName));

  if (!dirty) {
    return;
  }

  options.event.preventDefault();

  if (
    await options.confirmQuit({
      cardNames: options.unsavedCardNames,
      driverName: options.driverName,
    })
  ) {
    await options.destroyWindow();
  }
}

export async function handleAppQuitRequested(options: {
  unsavedCardNames: string[];
  driverName?: string;
  confirmQuit: (input: { cardNames: string[]; driverName?: string }) => Promise<boolean>;
  exitApp: (code: number) => Promise<void>;
}): Promise<void> {
  const dirty = hasQuitUnsavedChanges(options.unsavedCardNames, Boolean(options.driverName));

  if (!dirty) {
    await options.exitApp(0);
    return;
  }

  if (
    await options.confirmQuit({
      cardNames: options.unsavedCardNames,
      driverName: options.driverName,
    })
  ) {
    await options.exitApp(0);
  }
}