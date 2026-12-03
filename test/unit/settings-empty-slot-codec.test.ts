import { describe, expect, it } from 'vitest';
import type { RadioMemoryConfig, RadioMemoryMap } from '@springfield/ham-radio-api';
import { decodeMemoryMap, encodeMemoryMap } from '@springfield/ham-radio-utils';
import { MEMORY_MAP_EMPTY_U32 } from '../../app/utils/settings-empty-slot.ts';
import { buildEmptyWhenStructRecord } from '../../app/utils/settings-empty-slot.ts';

const memoryConfig: RadioMemoryConfig = {
  chunkSize: 0,
  addressSize: 0,
  addressEndianness: 'big',
  segments: { settings: { startAddress: 0, endAddress: 0xffff } },
};

const fmMemoryMap: RadioMemoryMap = {
  version: '1.0.0',
  structs: [
    {
      id: 'fmRadioList',
      seek: 0,
      count: 2,
      stride: 24,
      emptyWhen: { equals: 255 },
      fields: [
        {
          id: 'freq',
          type: 'u32',
          value: { kind: 'integer', min: 76_000_000, max: 108_000_000 },
        },
        { id: 'used', type: 'u8', value: { kind: 'integer', min: 0, max: 255 } },
        { id: 'name', type: 'u8', value: { kind: 'ascii', length: 16, pad: 0 } },
        { id: '_pad0', type: 'u8', reserved: true },
        { id: '_pad1', type: 'u8', reserved: true },
        { id: '_pad2', type: 'u8', reserved: true },
      ],
    },
  ],
};

describe('settings emptyWhen codec round trip', () => {
  it('should encode a cleared FM slot and decode back to null', () => {
    const contents = new Uint8Array(256).fill(0xa5);
    contents[0x00] = 0xa0;
    contents[0x01] = 0x4c;
    contents[0x02] = 0x40;
    contents[0x03] = 0x05;
    contents[0x04] = 0x00;
    contents.fill(0x54, 0x05, 0x05 + 5);

    const emptyRecord = buildEmptyWhenStructRecord(fmMemoryMap.structs[0]!);
    const encoded = encodeMemoryMap(
      fmMemoryMap,
      {
        fmRadioList: [emptyRecord, { freq: 88_100_000, used: 0, name: 'TEST0' }],
      },
      contents,
      memoryConfig,
    );

    const slot0 = encoded.subarray(0, 24);
    expect(slot0[0]).toBe(0xff);
    expect(slot0[1]).toBe(0xff);
    expect(slot0[2]).toBe(0xff);
    expect(slot0[3]).toBe(0xff);
    expect(slot0[4]).toBe(0xff);
    expect([...slot0.slice(5, 21)]).toEqual(Array(16).fill(0));
    expect(slot0[21]).toBe(0xa5);
    expect(slot0[22]).toBe(0xa5);
    expect(slot0[23]).toBe(0xa5);

    const decoded = decodeMemoryMap(fmMemoryMap, encoded, memoryConfig);
    expect(decoded.fmRadioList[0]).toBeNull();
    expect((decoded.fmRadioList[1] as Record<string, unknown>).freq).toBe(88_100_000);

    const programmed = encodeMemoryMap(
      fmMemoryMap,
      {
        fmRadioList: [{ freq: 88_100_000, used: 0, name: 'NEW' }, { freq: 88_100_000, used: 0, name: 'TEST0' }],
      },
      Uint8Array.from(encoded),
      memoryConfig,
    );

    const reprogrammed = decodeMemoryMap(fmMemoryMap, programmed, memoryConfig);
    expect((reprogrammed.fmRadioList[0] as Record<string, unknown>).freq).toBe(88_100_000);
    expect((reprogrammed.fmRadioList[0] as Record<string, unknown>).used).toBe(0);
    expect(emptyRecord.freq).toBe(MEMORY_MAP_EMPTY_U32);
  });
});