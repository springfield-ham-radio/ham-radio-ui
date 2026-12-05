import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();

vi.mock('~/utils/radio-memory-file-io', () => ({
  isTauriRuntime: () => true,
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));

vi.mock('~/utils/load-radio-config', () => ({
  loadRadioConfigFromFile: vi.fn(async () => ({
    id: { model: 'baofeng-uv5r', name: 'UV-5R', manufacturer: 'Baofeng' },
    version: '1.0.0',
  })),
}));

import { modelIdForPickedLocalFile } from '../../app/utils/radio-module-install.ts';

describe('modelIdForPickedLocalFile', () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue('{}');
  });

  it('should parse a module id from a local zip path', async () => {
    await expect(
      modelIdForPickedLocalFile({ path: '/tmp/radio-module-baofeng-uv5r-1.0.0.zip', kind: 'zip' }),
    ).resolves.toBe('baofeng-uv5r');
  });

  it('should read the model id from a local config JSON', async () => {
    await expect(modelIdForPickedLocalFile({ path: '/tmp/uv5r.json', kind: 'json' })).resolves.toBe(
      'baofeng-uv5r',
    );
    expect(invoke).toHaveBeenCalledWith('load_text_file', { path: '/tmp/uv5r.json' });
  });
});
