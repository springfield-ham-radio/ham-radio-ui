import { describe, expect, it } from 'vitest';
import { referencePageStatusLine } from '../../app/utils/reference-page-status.ts';

describe('reference page status', () => {
  it('should format the offline verified subtitle', () => {
    expect(referencePageStatusLine('2026-11-07')).toBe('Offline · verified 2026-11-07');
  });
});