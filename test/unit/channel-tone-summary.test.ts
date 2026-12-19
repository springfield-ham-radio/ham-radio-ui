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

  it('uses the simplex warning when RX tone is set on simplex, with or without TX tone', () => {
    const simplexNoTx = rxToneMuteWarning({
      receiveFrequency: Frequency(146_520_000),
      transmitFrequency: Frequency(146_520_000),
      transmitTone: { tone: 0, type: RadioToneType.CTCSS },
      receiveTone: { tone: 23, type: RadioToneType.DCS, polarity: 'R' },
    });

    expect(simplexNoTx?.variant).toBe('simplex');
    expect(rxToneMuteWarningMessage(simplexNoTx!)).toBe(
      "RX tone is set on a simplex channel. You'll only hear stations that send inverted DCS 023.",
    );

    const simplexWithTx = rxToneMuteWarning({
      receiveFrequency: Frequency(146_520_000),
      transmitFrequency: Frequency(146_520_000),
      transmitTone: { tone: 1000, type: RadioToneType.CTCSS },
      receiveTone: { tone: 1000, type: RadioToneType.CTCSS },
    });

    expect(simplexWithTx?.variant).toBe('simplex');
    expect(rxToneMuteWarningMessage(simplexWithTx!)).toBe(
      "RX tone is set on a simplex channel. You'll only hear stations that send 100.0 Hz.",
    );
  });

  it('uses the split warning when RX tone is set on a split channel with no TX tone', () => {
    const split = rxToneMuteWarning({
      receiveFrequency: Frequency(146_940_000),
      transmitFrequency: Frequency(146_340_000),
      transmitTone: { tone: 0, type: RadioToneType.CTCSS },
      receiveTone: { tone: 23, type: RadioToneType.DCS },
    });

    expect(split?.variant).toBe('split-no-tx-tone');
    expect(rxToneMuteWarningMessage(split!)).toBe(
      "RX tone is set but no TX tone is sent. You'll only hear stations that send DCS 023, and a repeater that needs a tone won't open.",
    );
  });

  it('hides the warning on RX-only channels and when RX tone is empty', () => {
    expect(
      rxToneMuteWarning({
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(0),
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
        receiveTone: { tone: 23, type: RadioToneType.DCS },
      }),
    ).toBeUndefined();

    expect(
      rxToneMuteWarning({
        receiveFrequency: Frequency(146_520_000),
        transmitFrequency: Frequency(146_520_000),
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
      }),
    ).toBeUndefined();
  });
});
