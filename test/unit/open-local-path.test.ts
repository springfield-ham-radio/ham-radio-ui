import { beforeEach, describe, expect, it, vi } from 'vitest';

const revealItemInDir = vi.fn();
const openPath = vi.fn();

vi.mock('@tauri-apps/plugin-opener', () => ({
  revealItemInDir,
  openPath,
}));

vi.mock('../../app/utils/radio-memory-file-io.ts', () => ({
  isTauriRuntime: () => true,
}));

describe('open-local-path', () => {
  beforeEach(() => {
    revealItemInDir.mockReset();
    openPath.mockReset();
    revealItemInDir.mockResolvedValue(undefined);
  });

  it('revealLocalPath highlights the capture file in the file manager', async () => {
    const { revealLocalPath } = await import('../../app/utils/open-local-path.ts');
    const capture = '/Users/me/HamBench/captures/sniffer-2026.json';

    await revealLocalPath(capture);

    expect(revealItemInDir).toHaveBeenCalledTimes(1);
    expect(revealItemInDir).toHaveBeenCalledWith(capture);
    expect(openPath).not.toHaveBeenCalled();
  });

  it('openExternalPath uses revealItemInDir (capture file action)', async () => {
    const { openExternalPath } = await import('../../app/utils/open-local-path.ts');
    const log = 'C:\\HamBench\\sniffer.log';

    await openExternalPath(log);

    expect(revealItemInDir).toHaveBeenCalledWith(log);
    expect(openPath).not.toHaveBeenCalled();
  });

  it('falls back to the parent folder when revealing the file fails', async () => {
    const { revealLocalPath } = await import('../../app/utils/open-local-path.ts');
    const capture = '/Users/me/HamBench/captures/sniffer-2026.json';

    revealItemInDir.mockRejectedValueOnce(new Error('not found'));
    revealItemInDir.mockResolvedValueOnce(undefined);

    await revealLocalPath(capture);

    expect(revealItemInDir).toHaveBeenNthCalledWith(1, capture);
    expect(revealItemInDir).toHaveBeenNthCalledWith(2, '/Users/me/HamBench/captures');
  });
});