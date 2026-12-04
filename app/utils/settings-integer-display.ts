import type { RadioSettingValue } from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import {
  displayUnitsToStored,
  formatMemoryMapFieldValue,
  memoryMapStorageOffset,
  storedUnitsToDisplay,
} from '@springfield/ham-radio-utils';
import { isMemoryMapEmptySlotSentinel } from '~/utils/settings-empty-slot';

function positiveFinite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/** EEPROM integer divisor: display value = (stored + storageOffset) / scale. */
export function settingsIntegerDisplayScale(field: Pick<RadioMemoryMapUiField, 'ui'>): number | undefined {
  return positiveFinite(field.ui.scale);
}

export function settingsIntegerStorageOffset(field: Pick<RadioMemoryMapUiField, 'ui'>): number {
  return memoryMapStorageOffset(field.ui);
}

/** True when stored values are shown in display units (scale and/or storageOffset). */
export function settingsIntegerUsesDisplayUnits(field: Pick<RadioMemoryMapUiField, 'ui'>): boolean {
  return settingsIntegerDisplayScale(field) !== undefined || settingsIntegerStorageOffset(field) !== 0;
}

export function settingsIntegerDisplayUnit(field: Pick<RadioMemoryMapUiField, 'ui'>): string | undefined {
  const unit = field.ui.unit;

  if (typeof unit !== 'string') {
    return undefined;
  }

  const trimmed = unit.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function settingsIntegerDisplayStep(field: Pick<RadioMemoryMapUiField, 'ui'>): number | undefined {
  return positiveFinite(field.ui.step);
}

export function storedIntegerToDisplay(
  stored: number,
  scale: number | undefined,
  storageOffset = 0,
): number {
  return storedUnitsToDisplay(stored, scale, storageOffset);
}

export function displayIntegerToStored(
  display: number,
  scale: number | undefined,
  storageOffset = 0,
): number {
  return displayUnitsToStored(display, scale, storageOffset);
}

function formatDisplayNumber(value: number, step: number | undefined): string {
  const digits = fractionDigitsFromStep(step);

  if (digits === undefined) {
    return String(value);
  }

  const fixed = value.toFixed(digits);

  if (digits === 0) {
    return fixed;
  }

  return fixed.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

function fractionDigitsFromStep(step: number | undefined): number | undefined {
  if (step === undefined) {
    return undefined;
  }

  const text = step.toString();
  const dot = text.indexOf('.');

  if (dot < 0) {
    return 0;
  }

  return text.length - dot - 1;
}

export function settingsIntegerFormatOptions(
  field: Pick<RadioMemoryMapUiField, 'ui'>,
): { useGrouping: false; maximumFractionDigits: number; minimumFractionDigits?: number } | undefined {
  if (!settingsIntegerUsesDisplayUnits(field)) {
    return undefined;
  }

  const digits = fractionDigitsFromStep(settingsIntegerDisplayStep(field)) ?? 0;

  return {
    useGrouping: false,
    maximumFractionDigits: digits,
    ...(digits > 0 ? { minimumFractionDigits: 0 } : {}),
  };
}

export function settingsIntegerDisplayMin(field: RadioMemoryMapUiField): number | undefined {
  if (field.value?.kind !== 'integer' || typeof field.value.min !== 'number') {
    return undefined;
  }

  if (!settingsIntegerUsesDisplayUnits(field)) {
    return field.value.min;
  }

  return storedUnitsToDisplay(
    field.value.min,
    settingsIntegerDisplayScale(field),
    settingsIntegerStorageOffset(field),
  );
}

export function settingsIntegerDisplayMax(field: RadioMemoryMapUiField): number | undefined {
  if (field.value?.kind !== 'integer' || typeof field.value.max !== 'number') {
    return undefined;
  }

  if (!settingsIntegerUsesDisplayUnits(field)) {
    return field.value.max;
  }

  return storedUnitsToDisplay(
    field.value.max,
    settingsIntegerDisplayScale(field),
    settingsIntegerStorageOffset(field),
  );
}

/**
 * Model value for UInputNumber. Scaled fields show null when the stored value is missing (empty list slots).
 */
export function settingsIntegerModelValue(
  field: RadioMemoryMapUiField,
  stored: RadioSettingValue | undefined,
): number | null {
  if (settingsIntegerUsesDisplayUnits(field)) {
    if (stored === undefined || stored === null) {
      return null;
    }

    if (typeof stored !== 'number' || !Number.isFinite(stored)) {
      return null;
    }

    if (isMemoryMapEmptySlotSentinel(stored)) {
      return null;
    }

    return storedUnitsToDisplay(
      stored,
      settingsIntegerDisplayScale(field),
      settingsIntegerStorageOffset(field),
    );
  }

  return typeof stored === 'number' && Number.isFinite(stored) ? stored : 0;
}

/**
 * Stored integer from the number input. Returns undefined when the user cleared the
 * box and the value must not default to zero (display-unit fields outside 0…min).
 */
export function settingsIntegerModelUpdate(
  field: RadioMemoryMapUiField,
  display: number | null | undefined,
): number | undefined {
  const hasNumber = typeof display === 'number' && Number.isFinite(display);

  if (!hasNumber) {
    if (settingsIntegerUsesDisplayUnits(field)) {
      return undefined;
    }

    return 0;
  }

  if (settingsIntegerUsesDisplayUnits(field)) {
    return displayUnitsToStored(
      display,
      settingsIntegerDisplayScale(field),
      settingsIntegerStorageOffset(field),
    );
  }

  return display;
}

export function settingsIntegerConstraintText(field: Pick<RadioMemoryMapUiField, 'value' | 'ui'>): string | undefined {
  if (field.value?.kind !== 'integer' || field.ui.widget === 'select') {
    return undefined;
  }

  if (typeof field.value.min !== 'number' || typeof field.value.max !== 'number') {
    return undefined;
  }

  const unit = settingsIntegerDisplayUnit(field);
  const step = settingsIntegerDisplayStep(field);

  if (settingsIntegerUsesDisplayUnits(field)) {
    const min = storedUnitsToDisplay(
      field.value.min,
      settingsIntegerDisplayScale(field),
      settingsIntegerStorageOffset(field),
    );
    const max = storedUnitsToDisplay(
      field.value.max,
      settingsIntegerDisplayScale(field),
      settingsIntegerStorageOffset(field),
    );
    const suffix = unit ? ` ${unit}` : '';

    return `Range ${formatDisplayNumber(min, step)}–${formatDisplayNumber(max, step)}${suffix}`;
  }

  return `Range ${field.value.min}–${field.value.max}`;
}

/**
 * Write-review and other human-readable settings text. Uses display units when ui.scale is set.
 */
export function formatSettingsReviewFieldValue(
  value: RadioSettingValue | undefined,
  field: Pick<RadioMemoryMapUiField, 'ui' | 'value' | 'fieldId'>,
): string {
  if (isMemoryMapEmptySlotSentinel(value)) {
    return '';
  }

  if (settingsIntegerUsesDisplayUnits(field) && typeof value === 'number' && Number.isFinite(value)) {
    const display = storedUnitsToDisplay(
      value,
      settingsIntegerDisplayScale(field),
      settingsIntegerStorageOffset(field),
    );
    const step = settingsIntegerDisplayStep(field);
    const unit = settingsIntegerDisplayUnit(field);
    const text = formatDisplayNumber(display, step);

    return unit ? `${text} ${unit}` : text;
  }

  return formatMemoryMapFieldValue(value, field);
}