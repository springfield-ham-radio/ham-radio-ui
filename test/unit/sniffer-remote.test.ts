import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  disconnect: vi.fn(),
  suspend: vi.fn(),
  resume: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock('../../app/utils/radio-memory-file-io.ts', () => ({
  isTauriRuntime: () => true,
}));

vi.mock('../../app/composables/useSniffer.ts', () => ({
  disconnectSharedSnifferEventSource: mocks.disconnect,
  suspendSnifferHealthReconnect: mocks.suspend,
  resumeSnifferHealthReconnect: mocks.resume,
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
}));

import { stopRemoteSniffer } from '../../app/utils/sniffer-remote.ts';
import {
  DEFAULT_SNIFFER_INSTALL_DIRECTORY,
  DEFAULT_SNIFFER_PORT,
  DEFAULT_SNIFFER_SSH_PORT,
  DEFAULT_SNIFFER_START_COMMAND,
} from '../../app/utils/sniffer-settings.ts';

const remoteSettings = {
  host: 'pi@192.168.1.10',
  port: DEFAULT_SNIFFER_PORT,
  installDirectory: DEFAULT_SNIFFER_INSTALL_DIRECTORY,
  startCommand: DEFAULT_SNIFFER_START_COMMAND,
  sshEnabled: true,
  sshPort: DEFAULT_SNIFFER_SSH_PORT,
  captureMode: 'remote' as const,
  comAppPort: '',
  comSnifferPort: '',
};

describe('sniffer remote SSH helpers', () => {
  beforeEach(() => {
    mocks.disconnect.mockClear();
    mocks.suspend.mockClear();
    mocks.resume.mockClear();
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue({ ok: true, message: 'Stopped sniffer.' });
  });

  it('should disconnect SSE and suspend health reconnect for the whole stop call', async () => {
    await stopRemoteSniffer(remoteSettings);

    expect(mocks.disconnect).toHaveBeenCalledTimes(1);
    expect(mocks.suspend).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledWith('stop_remote_sniffer', expect.any(Object));
    expect(mocks.resume).toHaveBeenCalledTimes(1);
    expect(mocks.suspend.mock.invocationCallOrder[0]).toBeLessThan(mocks.invoke.mock.invocationCallOrder[0]!);
    expect(mocks.invoke.mock.invocationCallOrder[0]).toBeLessThan(mocks.resume.mock.invocationCallOrder[0]!);
  });

  it('should resume health reconnect when the stop invoke fails', async () => {
    mocks.invoke.mockRejectedValueOnce(new Error('ssh failed'));

    await expect(stopRemoteSniffer(remoteSettings)).rejects.toThrow('ssh failed');

    expect(mocks.resume).toHaveBeenCalledTimes(1);
  });
});