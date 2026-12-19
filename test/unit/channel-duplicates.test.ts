import { describe, expect, it } from 'vitest';
import { Frequency, RadioChannelId, RadioToneType } from '@springfield/ham-radio-api';
import {
  channelDuplicateKey,
  defaultLibraryDuplicateRemovalIds,
  defaultRadioDuplicateRemovalSlots,
  findLibraryDuplicateGroups,
  findRadioDuplicateGroups,
} from '../../app/utils/channel-duplicates.ts';
import {
  PREDEFINED_CHANNEL_GROUP_IDS,
  predefinedChannelsForGroup,
} from '../../app/utils/predefined-channel-groups.ts';
import type { SavedChannel } from '../../app/utils/saved-channels-db.ts';

const baseChannel = (overrides: Partial<SavedChannel> = {}): SavedChannel => ({
  id: RadioChannelId('11111111-1111-1111-1111-111111111111'),
  kind: 'channel',
  name: 'Alpha',
  transmitFrequency: Frequency(146_520_000),
  receiveFrequency: Frequency(146_520_000),
  transmitTone: { tone: 885, type: RadioToneType.CTCSS },
  receiveTone: { tone: 0, type: RadioToneType.CTCSS },
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

describe('channel-duplicates', () => {
  it('matches RX/TX frequencies and tones while ignoring names', () => {
    const left = baseChannel({ name: 'One' });
    const right = baseChannel({
      id: RadioChannelId('22222222-2222-2222-2222-222222222222'),
      name: 'Two',
      createdAt: 2,
    });

    expect(channelDuplicateKey(left)).toBe(channelDuplicateKey(right));
    expect(findLibraryDuplicateGroups([left, right])).toHaveLength(1);
  });

  it('normalizes DCS polarity with default N', () => {
    const left = {
      receiveFrequency: Frequency(146_520_000),
      transmitFrequency: Frequency(146_520_000),
      transmitTone: { tone: 23, type: RadioToneType.DCS, polarity: 'N' as const },
      receiveTone: { tone: 23, type: RadioToneType.DCS },
    };

    const right = {
      receiveFrequency: Frequency(146_520_000),
      transmitFrequency: Frequency(146_520_000),
      transmitTone: { tone: 23, type: RadioToneType.DCS },
      receiveTone: { tone: 23, type: RadioToneType.DCS, polarity: 'N' as const },
    };

    expect(channelDuplicateKey(left)).toBe(channelDuplicateKey(right));
  });

  it('keeps the oldest createdAt library row and preselects newer duplicates', () => {
    const older = baseChannel({ createdAt: 10, updatedAt: 10 });
    const newer = baseChannel({
      id: RadioChannelId('22222222-2222-2222-2222-222222222222'),
      createdAt: 20,
      updatedAt: 20,
    });
    const groups = findLibraryDuplicateGroups([newer, older]);

    expect(groups[0]?.entries[0]?.id).toBe(older.id);
    expect(defaultLibraryDuplicateRemovalIds(groups[0]!)).toEqual([String(newer.id)]);
  });

  it('omits predefined channels from duplicate removal selection', () => {
    const builtin = predefinedChannelsForGroup(PREDEFINED_CHANNEL_GROUP_IDS.weather)?.[0];

    if (!builtin) {
      throw new Error('fixture predefined channel expected');
    }

    const custom = baseChannel({
      id: RadioChannelId('33333333-3333-3333-3333-333333333333'),
      transmitFrequency: builtin.transmitFrequency,
      receiveFrequency: builtin.receiveFrequency,
      transmitTone: builtin.transmitTone,
      receiveTone: builtin.receiveTone,
      createdAt: 5,
    });
    const groups = findLibraryDuplicateGroups([builtin, custom]);

    expect(defaultLibraryDuplicateRemovalIds(groups[0]!)).toEqual([String(custom.id)]);
  });

  it('keeps the lowest radio slot and preselects higher slots', () => {
    const groups = findRadioDuplicateGroups([
      {
        key: 'match',
        channelNumber: 12,
        name: 'High',
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_520_000),
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
      },
      {
        key: 'match',
        channelNumber: 3,
        name: 'Low',
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_520_000),
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
      },
    ]);

    expect(defaultRadioDuplicateRemovalSlots(groups[0]!)).toEqual([12]);
  });
});
