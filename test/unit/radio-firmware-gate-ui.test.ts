import type { RadioSessionInfo } from '@springfield/ham-radio-api';
import { describe, expect, it } from 'vitest';
import {
  driverFirmwareLineText,
  firmwareOutcomeFromSession,
  firmwareWarnReadOnlyBannerText,
  firmwareWarnToastDescription,
  radioReportIsFirmwareMismatch,
} from '../../app/utils/radio-firmware-gate-ui.ts';
import type { LoadedRadioConfig } from '../../app/utils/radio-catalog-db.ts';

function gatedConfig(): LoadedRadioConfig {
  return {
    id: { manufacturer: 'Quansheng', model: 'quansheng-uvk5', name: 'UV-K5' },
    version: '1.0.0',
    description: 'test',
    settingsSchema: {},
    memoryConfig: { chunkSize: 128, addressSize: 2, addressEndianness: 'little', segments: {} },
    serialConfig: { baudRate: 38400 },
    readMemory: [],
    writeMemory: [],
    firmware: {
      variable: 'firmwareVersion',
      label: 'stock firmware 2.01.x',
      match: { prefix: 'k5_2.01.' },
      onMismatch: { read: 'warn', write: 'refuse' },
    },
  };
}

function sessionFirmware(
  action: 'pass' | 'warn' | 'refuse',
  matched: boolean,
  value: string,
): RadioSessionInfo {
  return {
    operation: 'readMemory',
    completed: true,
    extracts: {},
    firmware: {
      variable: 'firmwareVersion',
      label: 'stock firmware 2.01.x',
      value,
      matched,
      action,
    },
  };
}

describe('radio firmware gate UI helpers', () => {
  it('formats the Driver tab firmware line for pass and warn', () => {
    expect(
      driverFirmwareLineText({
        variable: 'firmwareVersion',
        label: 'stock firmware 2.01.x',
        value: 'k5_2.01.23',
        matched: true,
        action: 'pass',
      }),
    ).toBe('Firmware: k5_2.01.23 · matches (stock firmware 2.01.x)');

    expect(
      driverFirmwareLineText({
        variable: 'firmwareVersion',
        label: 'stock firmware 2.01.x',
        value: 'EGZUMER v0.22',
        matched: false,
        action: 'warn',
      }),
    ).toBe('Firmware: EGZUMER v0.22 · not tested (stock firmware 2.01.x)');
  });

  it('builds warn toast text with default and custom messages', () => {
    expect(firmwareWarnToastDescription('stock firmware 2.01.x', 'EGZUMER v0.22')).toBe(
      'Unsupported firmware: expected stock firmware 2.01.x, radio reports EGZUMER v0.22.\nChannels were read but have not been tested with this firmware.',
    );

    expect(
      firmwareWarnToastDescription('label', 'x', 'Custom {label} saw {value}'),
    ).toContain('Custom label saw x');
  });

  it('builds the read-only banner and detects firmware mismatch reports', () => {
    expect(
      firmwareWarnReadOnlyBannerText({
        variable: 'firmwareVersion',
        label: 'stock firmware 2.01.x',
        value: 'EGZUMER v0.22',
        matched: false,
        action: 'warn',
      }),
    ).toBe(
      'Read-only: firmware EGZUMER v0.22 has not been tested with stock firmware 2.01.x. Writing is disabled.',
    );

    expect(
      radioReportIsFirmwareMismatch({
        context: { operation: 'write', step: 'write radio' },
        summary: 'Unsupported firmware',
        errors: { name: 'FirmwareMismatchError', message: 'bad' },
        environment: {} as never,
      }),
    ).toBe(true);
  });

  it('maps session outcomes for pass, warn, and refuse', () => {
    const config = gatedConfig();

    expect(firmwareOutcomeFromSession(config, sessionFirmware('pass', true, 'k5_2.01.23'))).toEqual({
      store: expect.objectContaining({ action: 'pass' }),
    });

    const warn = firmwareOutcomeFromSession(config, sessionFirmware('warn', false, 'EGZUMER v0.22'));
    expect(warn.store?.action).toBe('warn');
    expect(warn.warnDescription).toMatch(/Channels were read but have not been tested/);

    expect(firmwareOutcomeFromSession(config, sessionFirmware('refuse', false, 'bad'))).toEqual({});

    expect(firmwareOutcomeFromSession({ ...config, firmware: undefined }, sessionFirmware('pass', true, 'x'))).toEqual(
      {},
    );
  });
});
