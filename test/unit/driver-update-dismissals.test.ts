import { describe, expect, it } from 'vitest';
import { isDriverUpdateDismissed, type DriverUpdateDismissals } from '../../app/utils/driver-update-dismissals.ts';

describe('driver update dismissals', () => {
  const dismissals: DriverUpdateDismissals = {
    'quansheng-uvk5': '1.0.0-beta.2',
  };

  it('should not hide a newer strict release after dismissing a beta', () => {
    expect(isDriverUpdateDismissed('quansheng-uvk5', '1.0.0', dismissals)).toBe(false);
  });

  it('should hide the same dismissed beta version', () => {
    expect(isDriverUpdateDismissed('quansheng-uvk5', '1.0.0-beta.2', dismissals)).toBe(true);
  });
});
