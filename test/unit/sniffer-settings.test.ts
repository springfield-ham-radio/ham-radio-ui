import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SNIFFER_BASE_URL,
  DEFAULT_SNIFFER_HOST,
  DEFAULT_SNIFFER_INSTALL_DIRECTORY,
  DEFAULT_SNIFFER_PORT,
  DEFAULT_SNIFFER_START_COMMAND,
  DEFAULT_SNIFFER_SSH_PORT,
  readSnifferSshPort,
  snifferSshPortError,
  applySnifferRunsOn,
  captureModeFromSettings,
  isSnifferSshConfigured,
  parseSnifferSettings,
  snifferRunsOnFromSettings,
  snifferSettingsForManagementCheck,
  quoteRemoteShellArg,
  remoteDirectoryAssignmentRhs,
  serializeSnifferSettings,
  snifferApiUrl,
  snifferBindHost,
  snifferHttpUrl,
  snifferSshTarget,
} from '../../app/utils/sniffer-settings.ts';
import { snifferSettingsToRemoteConfig } from '../../app/utils/sniffer-ssh.ts';

describe('sniffer settings', () => {
  it('should default to localhost with SSH disabled', () => {
    expect(parseSnifferSettings(null)).toEqual({
      host: DEFAULT_SNIFFER_HOST,
      port: DEFAULT_SNIFFER_PORT,
      installDirectory: DEFAULT_SNIFFER_INSTALL_DIRECTORY,
      startCommand: DEFAULT_SNIFFER_START_COMMAND,
      sshEnabled: false,
      sshPort: DEFAULT_SNIFFER_SSH_PORT,
      captureMode: 'local',
      comAppPort: '',
      comSnifferPort: '',
    });
    expect(isSnifferSshConfigured(parseSnifferSettings(null))).toBe(false);
    expect(snifferRunsOnFromSettings(parseSnifferSettings(null))).toBe('this-computer');
    expect(snifferHttpUrl(parseSnifferSettings(null))).toBe(DEFAULT_SNIFFER_BASE_URL);
  });

  it('should fall back to the default host when storage is invalid', () => {
    expect(parseSnifferSettings('').host).toBe(DEFAULT_SNIFFER_HOST);
    expect(parseSnifferSettings('{').host).toBe(DEFAULT_SNIFFER_HOST);
    expect(parseSnifferSettings('[]').host).toBe(DEFAULT_SNIFFER_HOST);
  });

  it('should accept a host, port, install directory, run command, and the SSH checkbox', () => {
    expect(
      parseSnifferSettings(
        JSON.stringify({
          host: '192.168.1.10',
          port: 3010,
          installDirectory: '/opt/sniffer',
          startCommand: 'SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer',
          sshEnabled: true,
        }),
      ),
    ).toEqual({
      host: '192.168.1.10',
      port: 3010,
      installDirectory: '/opt/sniffer',
      startCommand: 'SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer',
      sshEnabled: true,
      sshPort: DEFAULT_SNIFFER_SSH_PORT,
      captureMode: 'remote',
      comAppPort: '',
      comSnifferPort: '',
    });
  });

  it('should split a legacy Sniffer URL into host and port', () => {
    expect(
      parseSnifferSettings(
        JSON.stringify({
          baseUrl: 'http://192.168.1.10:4010/',
          sshEnabled: true,
        }),
      ),
    ).toEqual({
      host: '192.168.1.10',
      port: 4010,
      installDirectory: DEFAULT_SNIFFER_INSTALL_DIRECTORY,
      startCommand: DEFAULT_SNIFFER_START_COMMAND,
      sshEnabled: true,
      sshPort: DEFAULT_SNIFFER_SSH_PORT,
      captureMode: 'remote',
      comAppPort: '',
      comSnifferPort: '',
    });
  });

  it('should keep a legacy remoteStartCommand as startCommand', () => {
    expect(
      parseSnifferSettings(
        JSON.stringify({
          host: '127.0.0.1',
          remoteStartCommand: 'SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer',
        }),
      ).startCommand,
    ).toBe('SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer');
  });

  it('should enable SSH from a legacy sshHost and move it into host when needed', () => {
    expect(
      parseSnifferSettings(
        JSON.stringify({
          baseUrl: 'http://127.0.0.1:3010',
          sshHost: 'pi@192.168.1.10',
          remoteDirectory: '~/ham-radio-sniffer',
          port: 3010,
        }),
      ),
    ).toEqual({
      host: 'pi@192.168.1.10',
      port: 3010,
      installDirectory: '~/ham-radio-sniffer',
      startCommand: DEFAULT_SNIFFER_START_COMMAND,
      sshEnabled: true,
      sshPort: DEFAULT_SNIFFER_SSH_PORT,
      captureMode: 'remote',
      comAppPort: '',
      comSnifferPort: '',
    });
  });

  it('should keep a LAN host and add a legacy SSH username', () => {
    expect(
      parseSnifferSettings(
        JSON.stringify({
          baseUrl: 'http://192.168.1.10:3010',
          sshHost: 'pi@192.168.1.10',
        }),
      ),
    ).toEqual({
      host: 'pi@192.168.1.10',
      port: 3010,
      installDirectory: DEFAULT_SNIFFER_INSTALL_DIRECTORY,
      startCommand: DEFAULT_SNIFFER_START_COMMAND,
      sshEnabled: true,
      sshPort: DEFAULT_SNIFFER_SSH_PORT,
      captureMode: 'remote',
      comAppPort: '',
      comSnifferPort: '',
    });
  });

  it('should map Bryan remote SSH settings to another computer capture mode', () => {
    const parsed = parseSnifferSettings(
      JSON.stringify({
        host: '192.168.40.20',
        port: 3010,
        installDirectory: '~/ham-radio-sniffer',
        startCommand: 'yarn start',
        sshEnabled: true,
        captureMode: 'remote',
      }),
    );

    expect(snifferRunsOnFromSettings(parsed)).toBe('another-computer');
    expect(captureModeFromSettings(parsed)).toBe('remote');
    expect(parsed.host).toBe('192.168.40.20');
    expect(parsed.startCommand).toBe('yarn start');
  });

  it('should use loopback for this-computer install checks while preserving stored host', () => {
    const remote = parseSnifferSettings(
      JSON.stringify({
        host: '192.168.40.20',
        port: 3010,
        captureMode: 'remote',
        sshEnabled: true,
        startCommand: 'yarn start',
      }),
    );

    const local = applySnifferRunsOn(remote, 'this-computer');
    const serialized = serializeSnifferSettings(local);
    const roundTrip = parseSnifferSettings(serialized);

    expect(roundTrip.captureMode).toBe('local');
    expect(roundTrip.sshEnabled).toBe(false);
    expect(roundTrip.host).toBe('192.168.40.20');
    expect(roundTrip.startCommand).toBe('yarn start');

    const check = snifferSettingsForManagementCheck(roundTrip);
    expect(check.host).toBe(DEFAULT_SNIFFER_HOST);
  });

  it('should round-trip local capture mode and Windows COM pair fields', () => {
    const parsed = parseSnifferSettings(
      JSON.stringify({
        host: '127.0.0.1',
        port: 3010,
        captureMode: 'local',
        comAppPort: 'COM20',
        comSnifferPort: 'COM21',
      }),
    );

    expect(parsed.captureMode).toBe('local');
    expect(parsed.comAppPort).toBe('COM20');
    expect(parsed.comSnifferPort).toBe('COM21');
    expect(JSON.parse(serializeSnifferSettings(parsed))).toMatchObject({
      captureMode: 'local',
      comAppPort: 'COM20',
      comSnifferPort: 'COM21',
    });
  });

  it('should derive HTTP URL, SSH target, and bind address from host and port', () => {
    expect(snifferHttpUrl({ host: 'pi@192.168.1.10', port: 3010 })).toBe('http://192.168.1.10:3010');
    expect(snifferSshTarget({ host: 'pi@192.168.1.10', port: 3010 })).toEqual({
      sshHost: 'pi@192.168.1.10',
      port: 3010,
    });
    expect(snifferSshTarget({ host: '192.168.1.10', port: DEFAULT_SNIFFER_PORT })).toEqual({
      sshHost: '192.168.1.10',
      port: DEFAULT_SNIFFER_PORT,
    });
    expect(snifferBindHost('127.0.0.1')).toBe('127.0.0.1');
    expect(snifferBindHost('192.168.1.10')).toBe('0.0.0.0');
  });

  it('should join API paths onto the HTTP origin', () => {
    expect(snifferApiUrl('http://127.0.0.1:3010/', '/api/health')).toBe('http://127.0.0.1:3010/api/health');
  });

  it('should default SSH port when storage omits the field', () => {
    const parsed = parseSnifferSettings(
      JSON.stringify({
        host: 'pi@192.168.1.10',
        port: 3010,
        sshEnabled: true,
      }),
    );

    expect(parsed.sshPort).toBe(DEFAULT_SNIFFER_SSH_PORT);
  });

  it('should validate and round-trip a custom SSH port', () => {
    expect(readSnifferSshPort(2222)).toBe(2222);
    expect(readSnifferSshPort(0)).toBe(DEFAULT_SNIFFER_SSH_PORT);
    expect(readSnifferSshPort(70_000)).toBe(DEFAULT_SNIFFER_SSH_PORT);
    expect(readSnifferSshPort(22.5)).toBe(DEFAULT_SNIFFER_SSH_PORT);
    expect(readSnifferSshPort('2222')).toBe(DEFAULT_SNIFFER_SSH_PORT);
    expect(snifferSshPortError(2222)).toBeUndefined();
    expect(snifferSshPortError(0)).toBeDefined();

    const roundTrip = parseSnifferSettings(
      JSON.stringify({
        host: '192.168.1.10',
        port: 3010,
        sshEnabled: true,
        sshPort: 2222,
      }),
    );
    expect(roundTrip.sshPort).toBe(2222);
    expect(JSON.parse(serializeSnifferSettings(roundTrip)).sshPort).toBe(2222);
  });

  it('should map local install/start onto bind-localhost without an SSH host', () => {
    expect(
      snifferSettingsToRemoteConfig({
        host: '127.0.0.1',
        port: 3010,
        installDirectory: '~/ham-radio-sniffer',
        startCommand: DEFAULT_SNIFFER_START_COMMAND,
        sshEnabled: false,
        sshPort: DEFAULT_SNIFFER_SSH_PORT,
      }),
    ).toEqual({
      sshEnabled: false,
      sshHost: '',
      sshPort: DEFAULT_SNIFFER_SSH_PORT,
      remoteDirectory: '~/ham-radio-sniffer',
      remoteStartCommand: DEFAULT_SNIFFER_START_COMMAND,
      port: 3010,
      bindHost: '127.0.0.1',
    });
  });

  it('should map a remote host onto SSH start/stop', () => {
    expect(
      snifferSettingsToRemoteConfig({
        host: 'pi@192.168.1.10',
        port: 4010,
        installDirectory: '/opt/sniffer',
        startCommand: 'SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer',
        sshEnabled: true,
        sshPort: 2222,
      }),
    ).toEqual({
      sshEnabled: true,
      sshHost: 'pi@192.168.1.10',
      sshPort: 2222,
      remoteDirectory: '/opt/sniffer',
      remoteStartCommand: 'SNIFFER_LOG_LEVEL=debug ./ham-radio-sniffer',
      port: 4010,
      bindHost: '0.0.0.0',
    });
  });

  it('should quote remote shell arguments for bash -lc', () => {
    expect(quoteRemoteShellArg(`/tmp/o'sniffer`)).toBe(`'/tmp/o'\\''sniffer'`);
  });

  it('should expand a leading tilde for remote directory assignments', () => {
    expect(remoteDirectoryAssignmentRhs('~')).toBe('"$HOME"');
    expect(remoteDirectoryAssignmentRhs('~/ham-radio-sniffer')).toBe('"$HOME/ham-radio-sniffer"');
    expect(remoteDirectoryAssignmentRhs('/opt/sniffer')).toBe("'/opt/sniffer'");
  });

  it('should round-trip settings through serialize and parse', () => {
    const settings = {
      captureMode: 'remote' as const,
      comAppPort: '',
      comSnifferPort: '',
      host: 'pi@192.168.1.10',
      port: 3010,
      installDirectory: '~/ham-radio-sniffer',
      startCommand: DEFAULT_SNIFFER_START_COMMAND,
      sshEnabled: true,
      sshPort: DEFAULT_SNIFFER_SSH_PORT,
    };

    expect(parseSnifferSettings(serializeSnifferSettings(settings))).toEqual(settings);
    expect(isSnifferSshConfigured(settings)).toBe(true);
  });
});
