import { Frequency, RadioChannelId, RadioToneType } from '@springfield/ham-radio-api';
import { describe, expect, it } from 'vitest';
import { formatDuplicateGroupSignature } from '../../app/utils/channel-duplicate-signature.ts';
import type { SavedChannel } from '../../app/utils/saved-channels-db.ts';

describe('formatDuplicateGroupSignature', () => {
  const channel: SavedChannel = {
    id: RadioChannelId('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
    name: 'A',
    transmitFrequency: Frequency(146_340_000),
    receiveFrequency: Frequency(146_940_000),
    transmitTone: { tone: 1072, type: RadioToneType.CTCSS },
    createdAt: 1,
    updatedAt: 2,
  };

  it('includes MHz pair, PL tone, and match count', () => {
    expect(formatDuplicateGroupSignature(channel, 2)).toBe(
      '146.9400 / 146.3400 MHz · PL 107.2 CTCSS · 2 matches',
    );
  });

  it('uses singular match label', () => {
    expect(formatDuplicateGroupSignature(channel, 1)).toContain('1 match');
  });
});