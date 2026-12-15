import { describe, expect, it } from 'vitest';
import { aprsCallsignsMatch, aprsMyCallField } from '~/utils/aprs-my-call';

describe('aprsMyCallField', () => {
  it('returns the stored callsign when set', () => {
    expect(aprsMyCallField('KF5UFJ-1', 'N0CALL')).toBe('KF5UFJ-1');
  });
});

describe('aprsCallsignsMatch', () => {
  it('matches canonical AX.25 forms', () => {
    expect(aprsCallsignsMatch('KF5UFJ-1', 'kf5ufj-1')).toBe(true);
    expect(aprsCallsignsMatch('KF5UFJ', 'KF5UFJ-0')).toBe(true);
    expect(aprsCallsignsMatch('KF5UFJ-1', 'KF5UFJ-7')).toBe(false);
  });
});
