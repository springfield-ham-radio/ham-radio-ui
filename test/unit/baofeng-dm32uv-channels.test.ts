import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { RadioMemoryConfig, RadioMemoryMap } from '@springfield/ham-radio-api';
import { RadioToneType } from '@springfield/ham-radio-api';
import {
  bindingsToChannels,
  collectChannelMemoryMapUiFields,
  createMemoryMapCodec,
  decodeMemoryMap,
  structInstanceAddress,
} from '@springfield/ham-radio-utils';
import { channelRowsFromProgram } from '../../app/composables/useRadio.ts';
import { memoryMapSupportsInvertedDcs } from '../../app/utils/channel-edit.ts';
import {
  collectCodecByteHits,
  describeMemoryMap,
  filterMemoryMap,
} from '../../app/utils/codec-display.ts';
import { hydrateRadioConfigFromDocuments } from '../../app/utils/radio-catalog-db.ts';
import { APP_HAM_RADIO_API_VERSION } from '../../app/utils/radio-module-install.ts';
import { isApiVersionCompatible } from '@springfield/ham-radio-registry';

const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/baofeng');
const config = JSON.parse(readFileSync(join(fixtureRoot, 'baofeng-dm32uv.json'), 'utf8'));
const memoryMap = JSON.parse(readFileSync(join(fixtureRoot, 'dm32uv-channels.json'), 'utf8')) as RadioMemoryMap;

const PAGE_SIZE = 4096;
const SEGMENT_BYTES = 819_200;

const dm32MemoryConfig: RadioMemoryConfig = {
  chunkSize: PAGE_SIZE,
  addressSize: 3,
  addressEndianness: 'little',
  segments: {
    mainConfig: { startAddress: 4096, endAddress: 823_295 },
  },
};

function packedImage(): Uint8Array {
  return new Uint8Array(SEGMENT_BYTES).fill(0xff);
}

function placePage(image: Uint8Array, physicalIndex: number, tag: number, body?: Uint8Array): void {
  const start = physicalIndex * PAGE_SIZE;

  if (body) {
    image.set(body, start);
  }

  image[start + PAGE_SIZE - 1] = tag;
}

function recordOffset(index: number): number {
  const struct = memoryMap.structs[0]!;
  return structInstanceAddress(struct, index) % PAGE_SIZE;
}

function writeLbcdMhz(body: Uint8Array, recordBase: number, fieldOffset: number, mhz: number): void {
  const scaled = Math.round((mhz * 1_000_000) / 10);
  let word = Number.parseInt(scaled.toString(10), 16);
  const base = recordBase + fieldOffset;

  for (let index = 0; index < 4; index += 1) {
    body[base + index] = word & 0xff;
    word = Math.floor(word / 256);
  }
}

function writeName(body: Uint8Array, recordBase: number, name: string): void {
  for (const [index, character] of [...name].entries()) {
    body[recordBase + index] = character.codePointAt(0) ?? 0xff;
  }
}

function syntheticDm32Image(): Uint8Array {
  const image = packedImage();
  const page12 = new Uint8Array(PAGE_SIZE).fill(0xff);
  const page13 = new Uint8Array(PAGE_SIZE).fill(0xff);

  page12[0] = 85;
  page12[1] = 0;

  const r0 = recordOffset(0);
  writeName(page12, r0, 'CH-1');
  writeLbcdMhz(page12, r0, 0x10, 146.52);
  writeLbcdMhz(page12, r0, 0x14, 146.52);
  page12[r0 + 0x21] = 0x00;
  page12[r0 + 0x22] = 0x10;
  page12[r0 + 0x23] = 0x54;
  page12[r0 + 0x24] = 0xc7;

  writeLbcdMhz(page13, recordOffset(84), 0x10, 433.5);

  placePage(image, 150, 0x12, page12);
  placePage(image, 7, 0x13, page13);

  return image;
}

describe('Baofeng DM-32UV paged channel map', () => {
  it('hydrates the fixture with the memory-map ref', () => {
    const radio = hydrateRadioConfigFromDocuments(config, { './dm32uv-channels.json': memoryMap });

    expect(radio.id.model).toBe('baofeng-dm32uv');
    expect(radio.capabilities?.channelProgramming).toBe(false);
    expect(radio.memoryMap).toMatchObject({ pageTable: memoryMap.pageTable });
    expect(isApiVersionCompatible(APP_HAM_RADIO_API_VERSION, radio.minApiVersion ?? '')).toBe(true);
  });

  it('places the last channel at logical 0x410f0', () => {
    expect(structInstanceAddress(memoryMap.structs[0]!, 3999)).toBe(0x410f0);
  });

  it('decodes programmed channels and extra UI fields', () => {
    const decoded = decodeMemoryMap(memoryMap, syntheticDm32Image(), dm32MemoryConfig);
    const channels = bindingsToChannels(memoryMap, decoded);

    expect(channels.map((entry) => entry.channelNumber)).toEqual([0, 84]);

    const first = channels[0]!.radioChannel;
    expect(typeof first !== 'string' && first.name).toBe('CH-1');
    expect(typeof first !== 'string' && first.receiveTone).toEqual({ tone: 1000, type: RadioToneType.CTCSS });
    expect(typeof first !== 'string' && first.transmitTone).toEqual({
      tone: 754,
      type: RadioToneType.DCS,
      polarity: 'R',
    });

    const extras = collectChannelMemoryMapUiFields(memoryMap).map((field) => field.ui.label);
    expect(extras).toEqual(['Mode', 'TX Inhibit', 'Power', 'Bandwidth', 'Timeslot', 'Color Code']);

    const rows = channelRowsFromProgram({ channels, settings: decoded });
    expect(rows).toHaveLength(2);
    expect(rows[0]?.name).toBe('CH-1');
  });

  it('reports inverted DCS support and leaves a paged image unchanged on encode', () => {
    expect(memoryMapSupportsInvertedDcs(memoryMap)).toBe(true);

    const image = syntheticDm32Image();
    const before = Buffer.from(image);
    const program = { channels: bindingsToChannels(memoryMap, decodeMemoryMap(memoryMap, image, dm32MemoryConfig)), settings: {} };
    const codec = createMemoryMapCodec({
      radioModel: 'baofeng-dm32uv',
      memoryMap,
      memoryConfig: dm32MemoryConfig,
    });

    const encoded = codec.encode(program, { contents: image, radioModel: 'baofeng-dm32uv' });
    expect(Buffer.from(encoded.contents)).toEqual(before);
  });

  it('maps no raw bytes in hex and driver codec views for paged maps', () => {
    const image = syntheticDm32Image();
    const scoped = filterMemoryMap(memoryMap, 'channels');
    expect(scoped.pageTable).toEqual(memoryMap.pageTable);

    const view = describeMemoryMap(scoped);
    expect(view.paged).toBe(true);
    expect(collectCodecByteHits(view, image.length, dm32MemoryConfig).size).toBe(0);
  });
});