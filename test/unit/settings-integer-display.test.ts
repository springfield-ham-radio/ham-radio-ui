import { describe, expect, it } from 'vitest';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { MEMORY_MAP_EMPTY_U32 } from '../../app/utils/settings-empty-slot.ts';
import {
  displayIntegerToStored,
  formatSettingsReviewFieldValue,
  settingsIntegerConstraintText,
  settingsIntegerDisplayMax,
  settingsIntegerDisplayMin,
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

function offsetHzField(): RadioMemoryMapUiField {
  return {
    path: 'vhfList.0.freq',
    structId: 'vhfList',
    fieldId: 'freq',
    ui: {
      group: 'vhf',
      label: 'Channel',
      widget: 'integer',
      scale: 1_000_000,
      storageOffset: -1_000_000,
      unit: 'MHz',
      step: 1,
    },
    value: { kind: 'integer', min: 174_000_000, max: 180_000_000 },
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

  it('should show null for the empty-slot frequency sentinel', () => {
    const field = scaledHzField();
    expect(settingsIntegerModelValue(field, MEMORY_MAP_EMPTY_U32)).toBeNull();
    expect(formatSettingsReviewFieldValue(MEMORY_MAP_EMPTY_U32, field)).toBe('');
  });

  it('should not default scaled blanks to stored zero', () => {
    const field = scaledHzField();
    expect(settingsIntegerModelUpdate(field, null)).toBeUndefined();
    expect(settingsIntegerModelUpdate(field, undefined)).toBeUndefined();
  });

  it('should ignore scaled blanks when zero is below the minimum', () => {
    const field = scaledHzField({
      path: 'fmAutoMuteReturnTime.seconds',
      structId: 'fmAutoMuteReturnTime',
      fieldId: 'seconds',
      ui: { group: 'fm', label: 'Time', widget: 'integer', scale: 1, step: 1 },
      value: { kind: 'integer', min: 1, max: 10 },
    });

    expect(settingsIntegerModelUpdate(field, null)).toBeUndefined();
  });

  it('should format help range and review text in display units', () => {
    const field = scaledHzField();

    expect(settingsIntegerConstraintText(field)).toBe('Range 76–108 MHz');
    expect(formatSettingsReviewFieldValue(88_100_000, field)).toBe('88.1 MHz');
    expect(formatSettingsReviewFieldValue(0, field)).toBe('0 MHz');
  });

  it('should not apply storageOffset to the empty-slot sentinel', () => {
    const field = offsetHzField();

    expect(settingsIntegerModelValue(field, MEMORY_MAP_EMPTY_U32)).toBeNull();
    expect(formatSettingsReviewFieldValue(MEMORY_MAP_EMPTY_U32, field)).toBe('');
    expect(settingsIntegerModelUpdate(field, null)).toBeUndefined();
  });

  it('should apply storageOffset with scale for display, edit, bounds, and review', () => {
    const field = offsetHzField();
    const scale = 1_000_000;
    const offset = -1_000_000;

    expect(storedIntegerToDisplay(174_000_000, scale, offset)).toBe(173);
    expect(displayIntegerToStored(172, scale, offset)).toBe(173_000_000);
    expect(settingsIntegerModelValue(field, 174_000_000)).toBe(173);
    expect(settingsIntegerModelUpdate(field, 172)).toBe(173_000_000);
    expect(settingsIntegerDisplayMin(field)).toBe(173);
    expect(settingsIntegerDisplayMax(field)).toBe(179);
    expect(settingsIntegerConstraintText(field)).toBe('Range 173–179 MHz');
    expect(formatSettingsReviewFieldValue(174_000_000, field)).toBe('173 MHz');
  });

  it('should treat offset zero like scale-only conversion (FM MHz)', () => {
    const field = scaledHzField({ ui: { ...scaledHzField().ui, storageOffset: 0 } });

    expect(storedIntegerToDisplay(88_100_000, 1_000_000, 0)).toBe(88.1);
    expect(settingsIntegerModelValue(field, 88_100_000)).toBe(88.1);
    expect(formatSettingsReviewFieldValue(88_100_000, field)).toBe('88.1 MHz');
    expect(settingsIntegerConstraintText(field)).toBe('Range 76–108 MHz');
  });

  it('should use display conversion when only storageOffset is set', () => {
    const field: RadioMemoryMapUiField = {
      path: 'demo.offsetOnly',
      structId: 'demo',
      fieldId: 'offsetOnly',
      ui: { group: 'demo', label: 'Demo', widget: 'integer', storageOffset: 5 },
      value: { kind: 'integer', min: 10, max: 20 },
    };

    expect(settingsIntegerModelValue(field, 10)).toBe(15);
    expect(settingsIntegerModelUpdate(field, 12)).toBe(7);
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