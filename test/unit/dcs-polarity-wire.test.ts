import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  Frequency,
  RadioModelId,
  RadioToneType,
  type RadioMemoryConfig,
  type RadioMemoryMap,
  type RadioProgram,
} from '@springfield/ham-radio-api';
import { createMemoryMapCodec } from '@springfield/ham-radio-utils';
import { MockLogLayer } from 'loglayer';
import { createProgrammedChannel } from '../../app/utils/channel-edit.ts';

describe('dcs polarity wire round-trip', () => {
  function uv5rCodec() {
    const rootDirectory = join(dirname(fileURLToPath(import.meta.url)), '../..');
    const memoryMap = JSON.parse(
      readFileSync(
        join(rootDirectory, 'node_modules/@springfield/radio-module-baofeng/src/shared/memory-maps/uv5r-settings.json'),
        'utf8',
      ),
    ) as RadioMemoryMap;
    const memoryConfig: RadioMemoryConfig = {
      chunkSize: 64,
      addressSize: 2,
      addressEndianness: 'big',
      segments: {
        channels: { startAddress: 0, endAddress: 6143 },
        settings: { startAddress: 7872, endAddress: 8191 },
      },
    };
    const modelId = 'baofeng-uv5r' as RadioModelId;
    const codec = createMemoryMapCodec({
      radioModel: modelId,
      memoryMap,
      memoryConfig,
      logger: new MockLogLayer(),
    });

    return { codec, memoryMap, modelId };
  }

  it('preserves inverted DCS on UV-5R encode and decode', () => {
    const { codec, memoryMap, modelId } = uv5rCodec();
    const empty: RadioProgram = { channels: [], settings: {} };
    const created = createProgrammedChannel({
      channelNumber: 1,
      memoryMap,
      source: {
        name: 'R-DCS',
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_520_000),
        transmitTone: { tone: 23, type: RadioToneType.DCS, polarity: 'R' },
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
      },
    });

    const encoded = codec.encode(
      { ...empty, channels: [created] },
      { contents: new Uint8Array(8192).fill(0xff), radioModel: modelId },
    );
    const decoded = codec.decode(encoded);
    const channel = decoded.channels[0]?.radioChannel;

    expect(channel).not.toBeTypeOf('string');

    if (!channel || typeof channel === 'string') {
      return;
    }

    expect(channel.transmitTone).toEqual({ tone: 23, type: RadioToneType.DCS, polarity: 'R' });
  });
});
