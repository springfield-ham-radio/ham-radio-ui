import { describe, expect, it } from 'vitest';
import { betaDriversToggleStep, betaDriversWarningConfirmed } from '../../app/utils/beta-driver-toggle.ts';

describe('beta driver settings toggle', () => {
  it('should turn the setting off without opening the warning', () => {
    const current = { enabled: true, acknowledgedAt: '2026-01-01T00:00:00.000Z' };

    expect(betaDriversToggleStep(current, false)).toEqual({
      settings: { ...current, enabled: false },
      openWarning: false,
    });
  });

  it('should open the warning the first time beta drivers are enabled', () => {
    const current = { enabled: false };

    expect(betaDriversToggleStep(current, true)).toEqual({
      settings: current,
      openWarning: true,
    });
  });

  it('should enable immediately after the warning was acknowledged', () => {
    const current = { enabled: false, acknowledgedAt: '2026-01-01T00:00:00.000Z' };

    expect(betaDriversToggleStep(current, true)).toEqual({
      settings: { enabled: true, acknowledgedAt: current.acknowledgedAt },
      openWarning: false,
    });
  });

  it('should record acknowledgement when the warning is confirmed', () => {
    const confirmed = betaDriversWarningConfirmed();

    expect(confirmed.enabled).toBe(true);
    expect(confirmed.acknowledgedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});