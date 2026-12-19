import { RadioToneType, type RadioTone } from '@springfield/ham-radio-api';

export type RadioToneDisplayStyle = 'saved' | 'review' | 'pack';

/**
 * User-facing tone label shared across library, radio tables, print, and import review.
 * Normal DCS: `DCS 023`. Inverted DCS: `DCS 023R` (codec map uses N/R suffixes).
 */
export function formatRadioToneDisplay(tone: RadioTone | undefined, style: RadioToneDisplayStyle = 'saved'): string {
  if (!tone?.tone) {
    return style === 'review' ? 'None' : '';
  }

  if (tone.type === RadioToneType.CTCSS) {
    const hz = (tone.tone / 10).toFixed(1);

    if (style === 'review') {
      return `CTCSS ${hz}`;
    }

    if (style === 'pack') {
      return `${hz} Hz`;
    }

    return `${hz} CTCSS`;
  }

  const code = String(Math.trunc(tone.tone)).padStart(3, '0');
  const suffix = tone.polarity === 'R' ? 'R' : '';

  return `DCS ${code}${suffix}`;
}
