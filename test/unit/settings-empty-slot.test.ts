import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap, RadioMemoryMapStruct } from '@springfield/ham-radio-api';
import {
  buildEmptyWhenStructRecord,
  fieldClearsEmptyWhenSlot,
  MEMORY_MAP_EMPTY_U32,
} from '../../app/utils/settings-empty-slot.ts';
import { setSettingArraySlot } from '../../app/utils/settings-empty-slot.ts';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';

const fmRadioListStruct: RadioMemoryMapStruct = {
  id: 'fmRadioList',
  seek: 0,
  count: 10,
  stride: 24,
  emptyWhen: { equals: 255 },
  fields: [
    {
      id: 'freq',
      type: 'u32',
      value: { kind: 'integer', min: 76_000_000, max: 108_000_000 },
      ui: {
        group: 'fm',
        label: 'Frequency',
        widget: 'integer',
        scale: 1_000_000,
        unit: 'MHz',
        step: 0.1,
      },
    },
    { id: 'used', type: 'u8', value: { kind: 'integer', min: 0, max: 255 } },
    { id: 'name', type: 'u8', value: { kind: 'ascii', length: 16, pad: 0 }, ui: { group: 'fm', label: 'Name', widget: 'text' } },
    { id: '_pad0', type: 'u8', reserved: true },
    { id: '_pad1', type: 'u8', reserved: true },
    { id: '_pad2', type: 'u8', reserved: true },
  ],
};

const fmMemoryMap: RadioMemoryMap = {
  version: '1.0.0',
  structs: [fmRadioListStruct],
};

const freqUiField: RadioMemoryMapUiField = {
  path: 'fmRadioList.0.freq',
  structId: 'fmRadioList',
  fieldId: 'freq',
  arrayIndex: 0,
  ui: fmRadioListStruct.fields[0]!.ui!,
  value: fmRadioListStruct.fields[0]!.value,
};

describe('settings-empty-slot', () => {
  it('should build the Kenwood empty FM record pattern', () => {
    expect(buildEmptyWhenStructRecord(fmRadioListStruct)).toEqual({
      freq: MEMORY_MAP_EMPTY_U32,
      used: 255,
      name: '',
    });
  });

  it('should replace an array slot as a whole record', () => {
    const next = setSettingArraySlot(
      {
        fmRadioList: [{ freq: 88_100_000, used: 0, name: 'TEST0' }, null],
      },
      'fmRadioList',
      0,
      buildEmptyWhenStructRecord(fmRadioListStruct),
    );

    expect(next.fmRadioList).toEqual([
      { freq: MEMORY_MAP_EMPTY_U32, used: 255, name: '' },
      null,
    ]);
  });

  it('should treat FM frequency as the emptyWhen clear field', () => {
    expect(fieldClearsEmptyWhenSlot(fmMemoryMap, freqUiField)).toBe(true);
    expect(
      fieldClearsEmptyWhenSlot(fmMemoryMap, {
        ...freqUiField,
        fieldId: 'name',
        path: 'fmRadioList.0.name',
      }),
    ).toBe(false);
  });
});