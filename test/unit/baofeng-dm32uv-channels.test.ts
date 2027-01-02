import { describe, expect, it } from 'vitest';
import type { RadioMemoryConfig } from '@springfield/ham-radio-api';
import { RadioToneType } from '@springfield/ham-radio-api';
import {
  collectChannelMemoryMapUiFields,
  createMemoryMapCodec,
  memoryMapChannelDisplayLabel,
  structInstanceAddress,
} from '@springfield/ham-radio-utils';
import { isApiVersionCompatible } from '@springfield/ham-radio-registry';
import { channelRowsFromProgram } from '../../app/composables/useRadio.ts';
import { memoryMapSupportsInvertedDcs } from '../../app/utils/channel-edit.ts';
import { collectCodecByteHits, describeMemoryMap, filterMemoryMap } from '../../app/utils/codec-display.ts';
import { APP_HAM_RADIO_API_VERSION } from '../../app/utils/radio-module-install.ts';
import { dm32uvChannelMap, hydrateDm32uvConfig, syntheticDm32uvImage } from '../helpers/dm32uv-image.ts';

function codecFor(radio = hydrateDm32uvConfig()) {
  return createMemoryMapCodec({
    radioModel: radio.id.model,
    memoryMap: radio.memoryMap,
    memoryConfig: radio.memoryConfig as RadioMemoryConfig,
  });
}

describe('Baofeng DM-32UV paged channel map', () => {
  it('hydrates the module config with its memory-map ref', () => {
    const radio = hydrateDm32uvConfig();

    expect(radio.id.model).toBe('baofeng-dm32uv');
    expect(radio.capabilities?.channelProgramming).toBe(false);
    expect(radio.memoryMap).toMatchObject({ pageTable: dm32uvChannelMap.pageTable });
    expect(isApiVersionCompatible(APP_HAM_RADIO_API_VERSION, radio.minApiVersion ?? '')).toBe(true);
  });

  it('places the last channel at logical 0x410f0', () => {
    expect(structInstanceAddress(dm32uvChannelMap.structs[0]!, 3999)).toBe(0x410f0);
  });

  it('decodes programmed channels and extra UI fields through the codec', () => {
    const program = codecFor().decode({ contents: syntheticDm32uvImage(), radioModel: 'baofeng-dm32uv' });

    expect(program.channels.map((entry) => entry.channelNumber)).toEqual([0, 84]);

    const first = program.channels[0]!.radioChannel;
    expect(typeof first !== 'string' && first.name).toBe('CH-1');
    expect(typeof first !== 'string' && first.receiveTone).toEqual({ tone: 1000, type: RadioToneType.CTCSS });
    expect(typeof first !== 'string' && first.transmitTone).toEqual({
      tone: 754,
      type: RadioToneType.DCS,
      polarity: 'R',
    });

    const extras = collectChannelMemoryMapUiFields(dm32uvChannelMap).map((field) => field.ui.label);
    expect(extras).toEqual(['Mode', 'TX Inhibit', 'Power', 'Bandwidth', 'Timeslot', 'Color Code']);

    const rows = channelRowsFromProgram(program);
    expect(rows.map((row) => row.name)).toEqual(['CH-1', '']);
    expect(program.zones).toEqual([
      { zoneNumber: 0, name: 'Alpha', channels: [0, 84] },
      { zoneNumber: 1, name: 'Empty', channels: [] },
    ]);
    expect(memoryMapChannelDisplayLabel(dm32uvChannelMap, 0)).toBe('1');
    expect(memoryMapChannelDisplayLabel(dm32uvChannelMap, 84)).toBe('85');
  });

  it('reports inverted DCS support and leaves a paged image unchanged on encode', () => {
    expect(memoryMapSupportsInvertedDcs(dm32uvChannelMap)).toBe(true);

    const codec = codecFor();
    const image = syntheticDm32uvImage();
    const before = Buffer.from(image);
    const program = codec.decode({ contents: image, radioModel: 'baofeng-dm32uv' });

    const encoded = codec.encode(program, { contents: image, radioModel: 'baofeng-dm32uv' });
    expect(Buffer.from(encoded.contents)).toEqual(before);
  });

  it('maps no raw bytes in hex and driver codec views for paged maps', () => {
    const scoped = filterMemoryMap(dm32uvChannelMap, 'channels');
    expect(scoped.pageTable).toEqual(dm32uvChannelMap.pageTable);

    const view = describeMemoryMap(scoped);
    expect(view.paged).toBe(true);
    expect(collectCodecByteHits(view, syntheticDm32uvImage().length).size).toBe(0);
  });
});
