import { describe, expect, it, vi } from 'vitest';
import {
  confirmUnsavedQuit,
  handleAppQuitRequested,
  handleWindowCloseRequested,
  quitUnsavedDescription,
  registerBrowserBeforeUnload,
} from '../../app/utils/close-guard.ts';

describe('close-guard helpers', () => {
  it('does not prevent a clean window close', async () => {
    const preventDefault = vi.fn();
    const destroyWindow = vi.fn();

    await handleWindowCloseRequested({
      unsavedCardNames: [],
      event: { preventDefault },
      confirmQuit: vi.fn(),
      destroyWindow,
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(destroyWindow).not.toHaveBeenCalled();
  });

  it('keeps the window open when a dirty close is canceled', async () => {
    const preventDefault = vi.fn();
    const destroyWindow = vi.fn();
    const confirmQuit = vi.fn(async () => false);

    await handleWindowCloseRequested({
      unsavedCardNames: ['UV-5R'],
      event: { preventDefault },
      confirmQuit,
      destroyWindow,
    });

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(confirmQuit).toHaveBeenCalledWith({ cardNames: ['UV-5R'], driverName: undefined });
    expect(destroyWindow).not.toHaveBeenCalled();
  });

  it('destroys the window after discard on a dirty close', async () => {
    const preventDefault = vi.fn();
    const destroyWindow = vi.fn(async () => {});
    const confirmQuit = vi.fn(async () => true);

    await handleWindowCloseRequested({
      unsavedCardNames: ['UV-5R'],
      event: { preventDefault },
      confirmQuit,
      destroyWindow,
    });

    expect(destroyWindow).toHaveBeenCalledOnce();
  });

  it('exits immediately when app-quit is clean', async () => {
    const exitApp = vi.fn(async () => {});

    await handleAppQuitRequested({
      unsavedCardNames: [],
      confirmQuit: vi.fn(),
      exitApp,
    });

    expect(exitApp).toHaveBeenCalledWith(0);
  });

  it('lists memory and driver text together on dirty app-quit', async () => {
    const exitApp = vi.fn(async () => {});
    const confirmQuit = vi.fn(async () => true);

    await handleAppQuitRequested({
      unsavedCardNames: ['UV-5R', 'D710'],
      driverName: 'Kenwood TM-D710A',
      confirmQuit,
      exitApp,
    });

    expect(confirmQuit).toHaveBeenCalledWith({
      cardNames: ['UV-5R', 'D710'],
      driverName: 'Kenwood TM-D710A',
    });
    expect(exitApp).toHaveBeenCalledWith(0);
  });

  it('prompts when only the driver is dirty', async () => {
    const exitApp = vi.fn(async () => {});
    const confirmQuit = vi.fn(async () => false);

    await handleAppQuitRequested({
      unsavedCardNames: [],
      driverName: 'UV-5R',
      confirmQuit,
      exitApp,
    });

    expect(confirmQuit).toHaveBeenCalledWith({ cardNames: [], driverName: 'UV-5R' });
    expect(exitApp).not.toHaveBeenCalled();
  });

  it('does not exit when dirty app-quit is canceled', async () => {
    const exitApp = vi.fn(async () => {});

    await handleAppQuitRequested({
      unsavedCardNames: ['UV-5R'],
      confirmQuit: vi.fn(async () => false),
      exitApp,
    });

    expect(exitApp).not.toHaveBeenCalled();
  });

  it('keeps the memory modal for memory-only quits', async () => {
    const confirmMemoryQuit = vi.fn(async () => true);
    const confirmDialog = vi.fn();

    expect(await confirmUnsavedQuit({ cardNames: ['UV-5R'] }, { confirmMemoryQuit, confirmDialog })).toBe(true);
    expect(confirmMemoryQuit).toHaveBeenCalledWith(['UV-5R']);
    expect(confirmDialog).not.toHaveBeenCalled();
  });

  it('asks once with Discard and quit when the driver is dirty, focusing Cancel', async () => {
    const confirmMemoryQuit = vi.fn();
    const confirmDialog = vi.fn(async () => 'cancel');
    const quit = { cardNames: ['UV-5R'], driverName: 'Kenwood TM-D710A' };

    expect(await confirmUnsavedQuit(quit, { confirmMemoryQuit, confirmDialog })).toBe(false);
    expect(confirmMemoryQuit).not.toHaveBeenCalled();
    expect(confirmDialog).toHaveBeenCalledWith({
      title: 'Quit and discard unsaved changes?',
      description: quitUnsavedDescription(quit),
      actions: [{ id: 'quit', label: 'Discard and quit', color: 'error' }],
      initialFocus: 'cancel',
    });

    confirmDialog.mockResolvedValue('quit');
    expect(await confirmUnsavedQuit(quit, { confirmMemoryQuit, confirmDialog })).toBe(true);
  });

  it('describes a driver-only quit and a combined quit', () => {
    expect(quitUnsavedDescription({ cardNames: [], driverName: 'UV-5R' })).toBe(
      'The driver UV-5R in the Driver editor has unsaved changes.',
    );
    expect(quitUnsavedDescription({ cardNames: ['D710'], driverName: 'UV-5R' })).toMatch(
      /^.*D710.*\. The driver UV-5R in the Driver editor has unsaved changes\.$/,
    );
  });

  it('registers beforeunload only outside Tauri', () => {
    const listeners = new Map<string, EventListener>();
    const addListener = vi.fn((type: string, listener: EventListener) => {
      listeners.set(type, listener);
    });

    registerBrowserBeforeUnload({
      isTauri: true,
      hasUnsaved: () => true,
      addListener,
    });
    expect(addListener).not.toHaveBeenCalled();

    registerBrowserBeforeUnload({
      isTauri: false,
      hasUnsaved: () => true,
      addListener,
    });
    expect(addListener).toHaveBeenCalledOnce();

    const event = { preventDefault: vi.fn(), returnValue: 'unset' } as unknown as BeforeUnloadEvent;
    listeners.get('beforeunload')?.(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.returnValue).toBe('');
  });
});
