// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDriverJsonFile } from '../../app/utils/driver-file-io.ts';

const open = vi.fn();
const invoke = vi.fn();

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: (...args: unknown[]) => open(...args),
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));

describe('openDriverJsonFile', () => {
  beforeEach(() => {
    open.mockReset();
    invoke.mockReset();
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('returns text and path in Tauri', async () => {
    open.mockResolvedValue('/tmp/driver.json');
    invoke.mockResolvedValue('{"id":{"model":"x","name":"x","manufacturer":"y"}}');

    const picked = await openDriverJsonFile();

    expect(picked).toEqual({ text: expect.any(String), path: '/tmp/driver.json' });
  });

  it('returns undefined when the dialog is canceled in Tauri', async () => {
    open.mockResolvedValue(null);
    expect(await openDriverJsonFile()).toBeUndefined();
  });

  it('returns the file name in the browser fallback', async () => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;

    const openSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function click(this: HTMLInputElement) {
      const file = new File(['{"ok":true}'], 'uv5r.json', { type: 'application/json' });
      Object.defineProperty(this, 'files', { value: [file] });
      this.dispatchEvent(new Event('change'));
    });

    const picked = await openDriverJsonFile();
    openSpy.mockRestore();

    expect(picked?.path).toBe('uv5r.json');
    expect(picked?.text).toContain('ok');
  });
});
