import { describe, expect, it } from 'vitest';
import { aprsMessageRetryBadgeLabel } from '~/utils/aprs-message-shortcut';

describe('aprs-message-shortcut', () => {
  it('formats retry badge label', () => {
    expect(aprsMessageRetryBadgeLabel(3, 15)).toBe('3 tries · 15s');
  });
});
