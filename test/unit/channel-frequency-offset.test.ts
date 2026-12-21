import { Frequency } from '@springfield/ham-radio-api';
import { describe, expect, it } from 'vitest';
import { formatChannelFrequencyOffset } from '../../app/utils/channel-frequency-offset.ts';

describe('formatChannelFrequencyOffset', () => {
  it('labels simplex when RX and TX match', () => {
    const hz = Frequency(146_520_000);
    expect(formatChannelFrequencyOffset(hz, hz)).toBe('Simplex');
  });

  it('formats negative offsets in MHz', () => {
    const rx = Frequency(146_940_000);
    const tx = Frequency(146_340_000);
    expect(formatChannelFrequencyOffset(rx, tx)).toBe('-0.600 MHz');
  });

  it('formats positive offsets in MHz', () => {
    const rx = Frequency(145_120_000);
    const tx = Frequency(448_125_000);
    expect(formatChannelFrequencyOffset(rx, tx)).toMatch(/^\+/);
  });
});