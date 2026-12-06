import type { RadioSessionInfo } from '@springfield/ham-radio-api';
import { FirmwareMismatchError } from '@springfield/ham-radio-driver';
import type { LoadedRadioConfig } from '~/utils/radio-catalog-db';
import { loadedRadioToRadio } from '~/utils/loaded-radio-to-radio';

export type DriverLastFirmware = NonNullable<RadioSessionInfo['firmware']>;

export function driverFirmwareLineText(firmware: DriverLastFirmware): string {
  const status = firmware.matched || firmware.action === 'pass' ? 'matches' : 'not tested';
  const value = firmware.value ?? '(unknown)';

  return `Firmware: ${value} · ${status} (${firmware.label})`;
}

export function firmwareWarnToastDescription(
  label: string,
  value: string | undefined,
  customMessage?: string,
): string {
  const template = customMessage ?? 'Unsupported firmware: expected {label}, radio reports {value}.';
  const line1 = template
    .replace(/\{label\}/g, label)
    .replace(/\{value\}/g, value ?? '(unknown)');

  return `${line1}\nChannels were read but have not been tested with this firmware.`;
}

export function firmwareOutcomeFromSession(
  config: LoadedRadioConfig,
  sessionInfo: RadioSessionInfo | undefined,
): { store?: DriverLastFirmware; warnDescription?: string } {
  const radio = loadedRadioToRadio(config);

  if (!radio.firmware || !sessionInfo?.firmware) {
    return {};
  }

  const firmware = sessionInfo.firmware;

  if (firmware.action === 'refuse') {
    return {};
  }

  const outcome: { store?: DriverLastFirmware; warnDescription?: string } = {
    store: firmware,
  };

  if (!firmware.matched && firmware.action === 'warn') {
    outcome.warnDescription = firmwareWarnToastDescription(
      radio.firmware.label,
      firmware.value,
      radio.firmware.message,
    );
  }

  return outcome;
}

export function isFirmwareMismatchError(cause: unknown): cause is FirmwareMismatchError {
  return cause instanceof FirmwareMismatchError;
}
