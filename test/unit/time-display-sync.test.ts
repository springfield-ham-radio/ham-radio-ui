// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTimeDisplaySyncListener } from '../../app/utils/time-display-sync.ts';
import { TIME_DISPLAY_CHANGED_EVENT, TIME_DISPLAY_STORAGE_KEY } from '../../app/utils/time-display.ts';

const listenMock = vi.fn();

vi.mock('@tauri-apps/api/event', () => ({
  listen: (...args: unknown[]) => listenMock(...args),
  emit: vi.fn(() => Promise.resolve()),
}));

describe('time display sync listener', () => {
  let tauriHandler: (() => void) | undefined;

  beforeEach(() => {
    tauriHandler = undefined;
    listenMock.mockReset();
    listenMock.mockImplementation((_event: string, handler: () => void) => {
      tauriHandler = handler;
      return Promise.resolve(() => undefined);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should reload on storage and tauri events, ignoring unrelated storage keys', () => {
    const onChange = vi.fn();
    const stop = installTimeDisplaySyncListener(onChange);

    window.dispatchEvent(new StorageEvent('storage', { key: TIME_DISPLAY_STORAGE_KEY }));
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'other-key' }));

    expect(onChange).toHaveBeenCalledTimes(2);

    tauriHandler?.();
    expect(onChange).toHaveBeenCalledTimes(3);

    stop();
  });

  it('should register the time-display-changed tauri event', () => {
    installTimeDisplaySyncListener(() => undefined);
    expect(listenMock).toHaveBeenCalledWith(TIME_DISPLAY_CHANGED_EVENT, expect.any(Function));
  });
});