import { describe, expect, it } from 'vitest';
import { Frequency, RadioToneType, type RadioProgrammedChannel } from '@springfield/ham-radio-api';
import {
  copyTargetsExcludingCard,
  portableChannelFromProgrammed,
  portableChannelsFromMemory,
} from '../../app/utils/radio-channel-copy.ts';

const programmed: RadioProgrammedChannel = {
  channelNumber: 3,
  radioChannel: {
    name: 'Simplex',
    receiveFrequency: Frequency(146_520_000),
    transmitFrequency: Frequency(146_520_000),
    receiveTone: { tone: 23, type: RadioToneType.DCS, polarity: 'R' },
    transmitTone: { tone: 1000, type: RadioToneType.CTCSS },
  },
  settings: { lowpower: 1 },
};

describe('portableChannelsFromMemory', () => {
  it('copies name, frequencies, and tones including DCS polarity', () => {
    expect(portableChannelFromProgrammed(programmed)).toEqual({
      name: 'Simplex',
      receiveFrequency: 146_520_000,
      transmitFrequency: 146_520_000,
      receiveTone: { tone: 23, type: RadioToneType.DCS, polarity: 'R' },
      transmitTone: { tone: 1000, type: RadioToneType.CTCSS },
    });
  });

  it('skips unresolved string records', () => {
    expect(
      portableChannelsFromMemory(
        [programmed, { channelNumber: 4, radioChannel: 'SKIP' }],
        [3, 4],
      ),
    ).toHaveLength(1);
  });
});

describe('copyTargetsExcludingCard', () => {
  it('drops the source card from copy targets', () => {
    expect(
      copyTargetsExcludingCard(
        [
          { id: 'a', name: 'UV-5R' },
          { id: 'b', name: 'TH-D74' },
        ],
        'a',
      ),
    ).toEqual([{ id: 'b', name: 'TH-D74' }]);
  });
});
