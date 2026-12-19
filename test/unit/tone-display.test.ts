import { describe, expect, it } from 'vitest';
import { RadioToneType } from '@springfield/ham-radio-api';
import { formatRadioToneDisplay } from '../../app/utils/tone-display.ts';

describe('tone-display', () => {
  it('formats CTCSS and DCS with optional inverted suffix', () => {
    expect(formatRadioToneDisplay({ tone: 885, type: RadioToneType.CTCSS }, 'saved')).toBe('88.5 CTCSS');
    expect(formatRadioToneDisplay({ tone: 23, type: RadioToneType.DCS }, 'saved')).toBe('DCS 023');
    expect(formatRadioToneDisplay({ tone: 23, type: RadioToneType.DCS, polarity: 'R' }, 'saved')).toBe('DCS 023R');
    expect(formatRadioToneDisplay({ tone: 23, type: RadioToneType.DCS, polarity: 'R' }, 'review')).toBe('DCS 023R');
  });
});
