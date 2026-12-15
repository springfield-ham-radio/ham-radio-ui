import { describe, expect, it } from 'vitest';
import { aprsCallsignsMatch } from '~/utils/aprs-own-call';

describe('aprsCallsignsMatch', () => {
  it('matches canonical AX.25 forms', () => {
    expect(aprsCallsignsMatch('KF5UFJ-1', 'kf5ufj-1')).toBe(true);
    expect(aprsCallsignsMatch('KF5UFJ', 'KF5UFJ-0')).toBe(true);
    expect(aprsCallsignsMatch('KF5UFJ-1', 'KF5UFJ-7')).toBe(false);
  });
});