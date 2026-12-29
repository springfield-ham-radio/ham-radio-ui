import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LoadedRadioConfig, RadioMemoryMap } from '@springfield/ham-radio-api';
import { structInstanceAddress } from '@springfield/ham-radio-utils';
import { hydrateRadioConfigFromDocuments } from '../../app/utils/radio-catalog-db.ts';

const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/baofeng');

/** The `$ref` string used by radio-module-baofeng's `configs/baofeng-dm32uv.json`. */
export const DM32UV_CHANNELS_REF = '../src/shared/memory-maps/dm32uv-channels.json';

export const dm32uvConfigJson = JSON.parse(readFileSync(join(fixtureRoot, 'baofeng-dm32uv.json'), 'utf8'));
export const dm32uvChannelMap = JSON.parse(
  readFileSync(join(fixtureRoot, 'dm32uv-channels.json'), 'utf8'),
) as RadioMemoryMap;

export function hydrateDm32uvConfig(): LoadedRadioConfig {
  return hydrateRadioConfigFromDocuments(structuredClone(dm32uvConfigJson), {
    [DM32UV_CHANNELS_REF]: structuredClone(dm32uvChannelMap),
  }) as LoadedRadioConfig;
}

const PAGE_SIZE = 4096;
const SEGMENT_BYTES = 819_200;

function recordOffset(index: number): number {
  return structInstanceAddress(dm32uvChannelMap.structs[0]!, index) % PAGE_SIZE;
}

function writeLbcdMhz(body: Uint8Array, base: number, mhz: number): void {
  let word = Number.parseInt(Math.round((mhz * 1_000_000) / 10).toString(10), 16);

  for (let index = 0; index < 4; index += 1) {
    body[base + index] = word & 0xff;
    word = Math.floor(word / 256);
  }
}

/**
 * Synthetic packed image: logical page 0x12 stored at physical page 150 and
 * page 0x13 at physical page 7, with channel records 0 and 84 programmed.
 */
export function syntheticDm32uvImage(): Uint8Array {
  const image = new Uint8Array(SEGMENT_BYTES).fill(0xff);
  const page12 = new Uint8Array(PAGE_SIZE).fill(0xff);
  const page13 = new Uint8Array(PAGE_SIZE).fill(0xff);

  page12[0] = 85;
  page12[1] = 0;

  const r0 = recordOffset(0);
  page12.set([...'CH-1'].map((character) => character.codePointAt(0)!), r0);
  writeLbcdMhz(page12, r0 + 0x10, 146.52);
  writeLbcdMhz(page12, r0 + 0x14, 146.52);
  page12.set([0x00, 0x10, 0x54, 0xc7], r0 + 0x21);

  writeLbcdMhz(page13, recordOffset(84) + 0x10, 433.5);

  for (const [physical, tag, body] of [
    [150, 0x12, page12],
    [7, 0x13, page13],
  ] as const) {
    image.set(body, physical * PAGE_SIZE);
    image[physical * PAGE_SIZE + PAGE_SIZE - 1] = tag;
  }

  return image;
}
