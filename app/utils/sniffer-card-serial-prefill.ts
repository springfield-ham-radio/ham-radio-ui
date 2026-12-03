import type { RadioId } from '@springfield/ham-radio-api';

import type { LoadedRadioConfig } from '~/utils/radio-catalog-db';

export type RadioConfigurationLookup = (radioId: RadioId) => LoadedRadioConfig | undefined;

/**
 * Resolves the active card's catalog config without throwing when the id or lookup is missing.
 */
export function resolveActiveRadioConfiguration(
  activeRadioId: RadioId | undefined,
  getRadioConfiguration: RadioConfigurationLookup | undefined,
): LoadedRadioConfig | undefined {
  if (!activeRadioId || typeof getRadioConfiguration !== 'function') {
    return undefined;
  }

  try {
    return getRadioConfiguration(activeRadioId);
  } catch {
    return undefined;
  }
}

export interface SnifferCardSerialHint {
  baudRate: number;
  rts: boolean;
  dtr: boolean;
}

/**
 * Optionally prefill sniffer capture serial fields from the active radio card (first visit only).
 */
export function applyOptionalCardSerialPrefill(options: {
  config: LoadedRadioConfig | undefined;
  captureRunning: boolean;
  hasPersistedCaptureSerialPrefs: boolean;
  apply: (hint: SnifferCardSerialHint) => void;
}): void {
  try {
    const serial = options.config?.serialConfig;
    if (!serial || options.captureRunning || options.hasPersistedCaptureSerialPrefs) {
      return;
    }

    options.apply({
      baudRate: serial.baudRate,
      rts: serial.rts ?? false,
      dtr: serial.dtr ?? false,
    });
  } catch {
    // Prefill is optional; never interrupt Sniffer mount.
  }
}