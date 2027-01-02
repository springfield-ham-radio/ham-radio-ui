import { describe, expect, it } from 'vitest';
import { bindingsToChannels, decodeMemoryMap } from '@springfield/ham-radio-utils';
import {
  driverCodecFixtureConfig,
  driverCodecFixtureMemory,
} from '../../app/utils/driver-codec-dev-fixture.ts';

describe('driver-codec-dev-fixture', () => {
  it('programs channel 1 for driver captures', () => {
    const config = driverCodecFixtureConfig();
    const { memory, program } = driverCodecFixtureMemory(config);
    const decoded = decodeMemoryMap(config.memoryMap!, memory, config.memoryConfig!);
    const channels = bindingsToChannels(config.memoryMap!, decoded);
    const records = decoded.channels;
    expect(Array.isArray(records) ? records.length : 0).toBeGreaterThan(1000);
    expect(program.channels.length).toBeGreaterThan(0);
    const first = channels.find((entry) => entry.channelNumber === 1);

    expect(channels.length).toBeGreaterThan(0);
    expect(first).toBeTruthy();
    expect(typeof first?.radioChannel !== 'string' && first?.radioChannel?.name).toBe('PTOWNV');
  });
});