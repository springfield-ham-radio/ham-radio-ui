import { describe, expect, it } from 'vitest';
import {
  formatPropagationUpdatedTime,
  propagationPageStatusLine,
} from '../../app/utils/propagation-page-status.ts';

describe('propagation page status', () => {
  it('should report loading and error states', () => {
    expect(propagationPageStatusLine({ loading: true })).toBe('Loading…');
    expect(
      propagationPageStatusLine({ loading: false, error: 'Network error' }),
    ).toBe('Could not load');
  });

  it('should format SFI and K with an updated time when data is present', () => {
    const line = propagationPageStatusLine({
      loading: false,
      conditions: {
        solarFlux: 148,
        kIndex: 2,
        fetchedAt: '2026-12-05T16:40:00.000Z',
      },
      locale: 'en-US',
    });

    expect(line).toBe(`SFI 148 · K 2 · updated ${formatPropagationUpdatedTime('2026-12-05T16:40:00.000Z', 'en-US')}`);
  });

  it('should keep the last good indices when a refresh fails', () => {
    expect(
      propagationPageStatusLine({
        loading: false,
        error: 'HTTP 503',
        conditions: {
          solarFlux: 120,
          kIndex: 3,
          fetchedAt: '2026-12-05T12:00:00.000Z',
        },
        locale: 'en-US',
      }),
    ).toContain('SFI 120 · K 3');
  });
});