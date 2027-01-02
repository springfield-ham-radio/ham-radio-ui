import { Frequency, RadioToneType } from '@springfield/ham-radio-api';
import { describe, expect, it } from 'vitest';
import { formatCombinedChannelTone } from '../../app/utils/channel-combined-tone.ts';

describe('formatCombinedChannelTone', () => {
  const matchedTone = { tone: 1148, type: RadioToneType.CTCSS };

  it('combines matching RX and TX tones as T/R', () => {
    expect(formatCombinedChannelTone(matchedTone, matchedTone)).toBe('114.8 T/R');
  });

  it('shows distinct tones when they differ', () => {
    const rx = { tone: 1072, type: RadioToneType.CTCSS };
    expect(formatCombinedChannelTone(matchedTone, rx)).toContain('/');
  });

  it('returns em dash when no tones are set', () => {
    expect(formatCombinedChannelTone(undefined, undefined)).toBe('—');
  });
});