import type { RadioSessionInfo } from '@springfield/ham-radio-api';
import type { LoadedRadioConfig } from '~/utils/radio-catalog-db';
import type { RadioErrorReport } from '~/utils/radio-error-report';
import type { SerializedError } from '~/utils/radio-error-report';

export type DriverLastFirmware = NonNullable<RadioSessionInfo['firmware']>;

export function driverFirmwareLineText(firmware: DriverLastFirmware): string {
  const status = firmware.action === 'pass' ? 'matches' : 'not tested';
  const value = firmware.value ?? '(unknown)';

  return `Firmware: ${value} · ${status} (${firmware.label})`;
}

export function isFirmwareMismatchCause(cause: unknown): boolean {
  if (typeof cause !== 'object' || cause === null) {
    return false;
  }

  const record = cause as { code?: string; name?: string };

  return record.code === 'FIRMWARE_MISMATCH' || record.name === 'FirmwareMismatchError';
}

export function radioReportIsFirmwareMismatch(report: RadioErrorReport | null | undefined): boolean {
  let current: SerializedError | undefined = report?.errors;

  while (current) {
    if (current.name === 'FirmwareMismatchError') {
      return true;
    }

    current = current.cause;
  }

  return false;
}

export function firmwareWarnReadOnlyBannerText(firmware: DriverLastFirmware | undefined): string {
  const value = firmware?.value?.trim() || '(unknown)';
  const label = firmware?.label?.trim() || 'the expected firmware';

  return `Read-only: firmware ${value} has not been tested with ${label}. Writing is disabled.`;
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
  if (!config.firmware || !sessionInfo?.firmware) {
    return {};
  }

  const firmware = sessionInfo.firmware;

  if (firmware.action === 'refuse') {
    return {};
  }

  const outcome: { store?: DriverLastFirmware; warnDescription?: string } = {
    store: firmware,
  };

  if (firmware.action === 'warn') {
    outcome.warnDescription = firmwareWarnToastDescription(
      config.firmware.label,
      firmware.value,
      config.firmware.message,
    );
  }

  return outcome;
}
