export interface CloseRequestedEvent {
  preventDefault: () => void;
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
  event: CloseRequestedEvent;
  confirmQuit: (cardNames: string[]) => Promise<boolean>;
  destroyWindow: () => Promise<void>;
}): Promise<void> {
  if (options.unsavedCardNames.length === 0) {
    return;
  }

  options.event.preventDefault();

  if (await options.confirmQuit(options.unsavedCardNames)) {
    await options.destroyWindow();
  }
}

export async function handleAppQuitRequested(options: {
  unsavedCardNames: string[];
  confirmQuit: (cardNames: string[]) => Promise<boolean>;
  exitApp: (code: number) => Promise<void>;
}): Promise<void> {
  if (options.unsavedCardNames.length === 0) {
    await options.exitApp(0);
    return;
  }

  if (await options.confirmQuit(options.unsavedCardNames)) {
    await options.exitApp(0);
  }
}

