import { describe, expect, it } from 'vitest';
import { diagnoseSerialError } from '../../app/utils/serial-connection-diagnosis.ts';
import type { RadioErrorReport } from '../../app/utils/radio-error-report.ts';
import type { SerialPortHardware } from '../../app/utils/serial-port-info.ts';
import { rememberListedSerialPortHardware } from '../../app/utils/serial-port-hardware-cache.ts';

function report(overrides: Partial<RadioErrorReport> & { summary: string }): RadioErrorReport {
  return {
    context: { operation: 'read', step: 'connect', port: 'COM3', ...(overrides.context ?? {}) },
    summary: overrides.summary,
    errors: overrides.errors ?? { name: 'Error', message: overrides.summary },
    environment: overrides.environment ?? {
      appVersion: '1.0.0',
      build: 'local',
      commit: 'abc',
      apiVersion: '1.0.0',
      driverVersion: '1.0.0',
      os: 'test',
    },
  };
}

describe('diagnoseSerialError', () => {
  const prolificUsb: SerialPortHardware = {
    path: 'COM3',
    kind: 'usb',
    vid: 0x067b,
  };

  it('matches causes in priority order across the summary and cause chain', () => {
    const permission = report({
      summary: 'Permission denied opening COM3',
      errors: {
        name: 'Error',
        message: 'port busy',
        cause: { name: 'Error', message: 'access denied' },
      },
    });

    expect(diagnoseSerialError(permission)?.cause).toBe('permission-denied');

    expect(diagnoseSerialError(report({ summary: 'Resource busy' }))?.cause).toBe('port-busy');
    expect(diagnoseSerialError(report({ summary: 'No such file or directory' }))?.cause).toBe('port-not-found');
    expect(diagnoseSerialError(report({ summary: 'The port did not reappear' }))?.cause).toBe('port-lost');
    expect(diagnoseSerialError(report({ summary: 'Radio did not respond' }))?.cause).toBe('no-response');
  });

  it('shows the Linux dialout command for permission-denied on Linux', () => {
    const diagnosis = diagnoseSerialError(report({ summary: 'Permission denied' }), { platform: 'linux' });

    expect(diagnosis?.steps.join(' ')).toContain('sudo usermod -aG dialout "$USER"');
    expect(diagnosis?.docAnchor).toBe('permission-denied');
  });

  it('appends the Windows Prolific hint when the failed port is Prolific', () => {
    rememberListedSerialPortHardware({ COM3: prolificUsb });

    const diagnosis = diagnoseSerialError(report({ summary: 'Radio did not respond' }), { platform: 'windows' });

    expect(diagnosis?.steps.join(' ')).toContain('Device Manager error code 10');
  });

  it('returns undefined for firmware mismatch, write-verify, and cancel errors', () => {
    const firmware = report({
      summary: 'Unsupported firmware',
      errors: { name: 'FirmwareMismatchError', message: 'Firmware mismatch' },
    });

    expect(diagnoseSerialError(firmware)).toBeUndefined();

    const verify = report({
      summary: 'Write verify failed',
      context: { operation: 'write', step: 'write radio' },
    });

    expect(diagnoseSerialError(verify)).toBeUndefined();

    const canceled = report({
      summary: 'Transfer canceled',
      context: { operation: 'read', step: 'cancel read' },
    });

    expect(diagnoseSerialError(canceled)).toBeUndefined();
  });
});