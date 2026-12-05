import type { BetaDriverSettings } from '~/utils/beta-driver-settings';

export interface BetaDriversToggleStep {
  settings: BetaDriverSettings;
  openWarning: boolean;
}

/** Next state when the Show beta drivers switch is toggled in Preferences → Drivers. */
export function betaDriversToggleStep(
  current: BetaDriverSettings,
  enabled: boolean,
): BetaDriversToggleStep {
  if (!enabled) {
    return {
      settings: { ...current, enabled: false },
      openWarning: false,
    };
  }

  if (current.acknowledgedAt) {
    return {
      settings: { ...current, enabled: true },
      openWarning: false,
    };
  }

  return {
    settings: current,
    openWarning: true,
  };
}

export function betaDriversWarningConfirmed(): BetaDriverSettings {
  return {
    enabled: true,
    acknowledgedAt: new Date().toISOString(),
  };
}