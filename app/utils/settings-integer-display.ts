import type { RadioSettingValue } from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { formatMemoryMapFieldValue } from '@springfield/ham-radio-utils';

function positiveFinite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/** EEPROM integer divisor: display value = stored / scale. */
export function settingsIntegerDisplayScale(field: Pick<RadioMemoryMapUiField, 'ui'>): number | undefined {
  return positiveFinite(field.ui.scale);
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

export function storedIntegerToDisplay(stored: number, scale: number): number {
  return stored / scale;
}

export function displayIntegerToStored(display: number, scale: number): number {
  return Math.round(display * scale);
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
  const scale = settingsIntegerDisplayScale(field);

  if (!scale) {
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
  const scale = settingsIntegerDisplayScale(field);

  if (!scale || field.value?.kind !== 'integer' || typeof field.value.min !== 'number') {
    return field.value?.kind === 'integer' ? field.value.min : undefined;
  }

  return field.value.min / scale;
}

export function settingsIntegerDisplayMax(field: RadioMemoryMapUiField): number | undefined {
  const scale = settingsIntegerDisplayScale(field);

  if (!scale || field.value?.kind !== 'integer' || typeof field.value.max !== 'number') {
    return field.value?.kind === 'integer' ? field.value.max : undefined;
  }

  return field.value.max / scale;
}

/**
 * Model value for UInputNumber. Scaled fields show null when the stored value is missing (empty list slots).
 */
export function settingsIntegerModelValue(
  field: RadioMemoryMapUiField,
  stored: RadioSettingValue | undefined,
): number | null {
  const scale = settingsIntegerDisplayScale(field);

  if (scale) {
    if (stored === undefined || stored === null) {
      return null;
    }

    if (typeof stored !== 'number' || !Number.isFinite(stored)) {
      return null;
    }

    return storedIntegerToDisplay(stored, scale);
  }

  return typeof stored === 'number' && Number.isFinite(stored) ? stored : 0;
}

export function settingsIntegerModelUpdate(
  field: RadioMemoryMapUiField,
  display: number | null | undefined,
): number {
  const scale = settingsIntegerDisplayScale(field);
  const numeric = typeof display === 'number' && Number.isFinite(display) ? display : 0;

  if (scale) {
    return displayIntegerToStored(numeric, scale);
  }

  return numeric;
}

export function settingsIntegerConstraintText(field: Pick<RadioMemoryMapUiField, 'value' | 'ui'>): string | undefined {
  if (field.value?.kind !== 'integer' || field.ui.widget === 'select') {
    return undefined;
  }

  if (typeof field.value.min !== 'number' || typeof field.value.max !== 'number') {
    return undefined;
  }

  const scale = settingsIntegerDisplayScale(field);
  const unit = settingsIntegerDisplayUnit(field);
  const step = settingsIntegerDisplayStep(field);

  if (scale) {
    const min = storedIntegerToDisplay(field.value.min, scale);
    const max = storedIntegerToDisplay(field.value.max, scale);
    const suffix = unit ? ` ${unit}` : '';
    const range = `Range ${formatDisplayNumber(min, step)}–${formatDisplayNumber(max, step)}${suffix}`;

    return range;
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
  const scale = settingsIntegerDisplayScale(field);

  if (scale && typeof value === 'number' && Number.isFinite(value)) {
    const display = storedIntegerToDisplay(value, scale);
    const step = settingsIntegerDisplayStep(field);
    const unit = settingsIntegerDisplayUnit(field);
    const text = formatDisplayNumber(display, step);

    return unit ? `${text} ${unit}` : text;
  }

  return formatMemoryMapFieldValue(value, field);
}