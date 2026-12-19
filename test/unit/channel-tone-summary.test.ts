import { describe, expect, it } from 'vitest';
import { Frequency, RadioToneType } from '@springfield/ham-radio-api';
import {
  describeChannelTones,
  rxToneMuteWarning,
  rxToneMuteWarningMessage,
} from '../../app/utils/channel-tone-summary.ts';

describe('channel-tone-summary', () => {
  it('describes TX and RX parts with tone formatting', () => {
    const summary = describeChannelTones({
      receiveFrequency: Frequency(146_940_000),
      transmitFrequency: Frequency(146_340_000),
      transmitTone: { tone: 1000, type: RadioToneType.CTCSS },
      receiveTone: { tone: 23, type: RadioToneType.DCS, polarity: 'R' },
    });

    expect(summary).toBe(
      'Sends 146.34 MHz with 100.0 Hz · Listens on 146.94 MHz, needs inverted DCS 023',
    );
  });

  it('warns on simplex RX tone and on split with no TX tone', () => {
    const simplex = rxToneMuteWarning({
      receiveFrequency: Frequency(146_520_000),
      transmitFrequency: Frequency(146_520_000),
      transmitTone: { tone: 1000, type: RadioToneType.CTCSS },
      receiveTone: { tone: 1000, type: RadioToneType.CTCSS },
    });

    expect(simplex?.variant).toBe('simplex');
    expect(rxToneMuteWarningMessage(simplex!)).toContain('simplex channel');

    const split = rxToneMuteWarning({
      receiveFrequency: Frequency(146_940_000),
      transmitFrequency: Frequency(146_340_000),
      transmitTone: { tone: 0, type: RadioToneType.CTCSS },
      receiveTone: { tone: 23, type: RadioToneType.DCS },
    });

    expect(split?.variant).toBe('split-no-tx-tone');
    expect(rxToneMuteWarningMessage(split!)).toContain("won't open");
  });
});