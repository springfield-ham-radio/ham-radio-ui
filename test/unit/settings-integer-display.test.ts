import { describe, expect, it } from 'vitest';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import {
  displayIntegerToStored,
  formatSettingsReviewFieldValue,
  settingsIntegerConstraintText,
  settingsIntegerModelUpdate,
  settingsIntegerModelValue,
  storedIntegerToDisplay,
} from '../../app/utils/settings-integer-display.ts';

function scaledHzField(extra?: Partial<RadioMemoryMapUiField>): RadioMemoryMapUiField {
  return {
    path: 'fmRadioList.0.freq',
    structId: 'fmRadioList',
    fieldId: 'freq',
    ui: {
      group: 'fm-broadcasting',
      label: 'Frequency',
      widget: 'integer',
      scale: 1_000_000,
      unit: 'MHz',
      step: 0.1,
    },
    value: { kind: 'integer', min: 76_000_000, max: 108_000_000 },
    ...extra,
  };
}

describe('settings-integer-display', () => {
  it('should convert stored hertz to megahertz for display and back', () => {
    expect(storedIntegerToDisplay(88_100_000, 1_000_000)).toBe(88.1);
    expect(displayIntegerToStored(88.1, 1_000_000)).toBe(88_100_000);
    expect(displayIntegerToStored(101.1, 1_000_000)).toBe(101_100_000);
    expect(displayIntegerToStored(107.9, 1_000_000)).toBe(107_900_000);
  });

  it('should round 0.1 MHz steps without float drift', () => {
    const display = 88.1 + 0.1;
    expect(displayIntegerToStored(display, 1_000_000)).toBe(88_200_000);
  });

  it('should show null for a scaled field when the slot is empty', () => {
    const field = scaledHzField();

    expect(settingsIntegerModelValue(field, null)).toBeNull();
    expect(settingsIntegerModelValue(field, undefined)).toBeNull();
    expect(settingsIntegerModelValue(field, 88_100_000)).toBe(88.1);
  });

  it('should keep zero for unscaled missing values', () => {
    const field: RadioMemoryMapUiField = {
      path: 'settings.squelch',
      structId: 'settings',
      fieldId: 'squelch',
      ui: { group: 'basic', label: 'Squelch', widget: 'integer' },
      value: { kind: 'integer', min: 0, max: 9 },
    };

    expect(settingsIntegerModelValue(field, undefined)).toBe(0);
    expect(settingsIntegerModelUpdate(field, null)).toBe(0);
  });

  it('should store zero when a scaled input is cleared', () => {
    const field = scaledHzField();
    expect(settingsIntegerModelUpdate(field, null)).toBe(0);
    expect(settingsIntegerModelUpdate(field, undefined)).toBe(0);
  });

  it('should format help range and review text in display units', () => {
    const field = scaledHzField();

    expect(settingsIntegerConstraintText(field)).toBe('Range 76–108 MHz');
    expect(formatSettingsReviewFieldValue(88_100_000, field)).toBe('88.1 MHz');
    expect(formatSettingsReviewFieldValue(0, field)).toBe('0 MHz');
  });

  it('should fall back to codec formatting when no scale is set', () => {
    const field: RadioMemoryMapUiField = {
      path: 'settings.squelch',
      structId: 'settings',
      fieldId: 'squelch',
      ui: { group: 'basic', label: 'Squelch', widget: 'integer' },
      value: { kind: 'integer', min: 0, max: 9 },
    };

    expect(formatSettingsReviewFieldValue(5, field)).toBe('5');
    expect(settingsIntegerConstraintText(field)).toBe('Range 0–9');
  });
});