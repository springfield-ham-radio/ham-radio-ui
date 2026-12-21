import { describe, expect, it } from 'vitest';
import {
  aprsCommentFrequencyHz,
  aprsRawSegments,
  formatAprsCoordinates,
} from '~/utils/aprs-inspector';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import { createAprsFoldState, foldAprsLine } from '~/utils/aprs-stations';

describe('aprsRawSegments', () => {
  it('colors a TNC2 header and information field', () => {
    const segments = aprsRawSegments('N0CALL>APRS,WIDE1-1:!4903.50N/07201.75W-Comment');

    expect(segments.map((segment) => segment.tone)).toEqual(['src', 'plain', 'dst', 'path', 'plain', 'info']);
    expect(segments.map((segment) => segment.text).join('')).toBe('N0CALL>APRS,WIDE1-1:!4903.50N/07201.75W-Comment');
  });
});

describe('aprsCommentFrequencyHz', () => {
  it('reads MHz and normalizes short megahertz tokens', () => {
    expect(aprsCommentFrequencyHz('Listening 146.52 MHz')).toBe(146_520_000);
    expect(aprsCommentFrequencyHz('T446.0 simplex')).toBe(446_000_000);
  });
});

describe('formatAprsCoordinates', () => {
  it('formats a decoded station position', () => {
    const line = 'N0CALL>APRS:!4903.50N/07201.75W-';
    const fold = createAprsFoldState();
    foldAprsLine(fold, line, decodeAprsMonitorLine(line), '2026-11-07T18:00:00.000Z');
    const station = fold.stations[0]!;

    expect(formatAprsCoordinates(station)).toMatch(/49\.0583°/);
    expect(formatAprsCoordinates(station)).toContain('72.0292°');
  });
});
