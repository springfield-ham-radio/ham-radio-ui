// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TIME_DISPLAY_STORAGE_KEY } from '../../app/utils/time-display.ts';

vi.mock('@tauri-apps/api/event', () => ({
  emit: vi.fn(() => Promise.resolve()),
  listen: vi.fn(() => Promise.resolve(() => undefined)),
}));

describe('time display sync plugin', () => {
  const applyStoredSettings = vi.fn();
  const useTimeDisplay = vi.fn(() => ({ applyStoredSettings }));

  beforeEach(() => {
    applyStoredSettings.mockClear();
    useTimeDisplay.mockClear();
    vi.stubGlobal('defineNuxtPlugin', (setup: () => void) => setup);
    vi.stubGlobal('useTimeDisplay', useTimeDisplay);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should resolve useTimeDisplay during setup and reapply stored settings on storage events', async () => {
    const { default: plugin } = await import('../../app/plugins/time-display-sync.client.ts');
    (plugin as unknown as () => void)();

    expect(useTimeDisplay).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new StorageEvent('storage', { key: TIME_DISPLAY_STORAGE_KEY }));

    expect(applyStoredSettings).toHaveBeenCalledTimes(1);
    expect(useTimeDisplay).toHaveBeenCalledTimes(1);
  });
});