export const BETA_DRIVER_STORAGE_KEY = 'ham-radio-beta-drivers';

export interface BetaDriverSettings {
  enabled: boolean;
  acknowledgedAt: string | undefined;
}

export function defaultBetaDriverSettings(): BetaDriverSettings {
  return {
    enabled: false,
    acknowledgedAt: undefined,
  };
}

export function parseBetaDriverSettings(raw: string | null): BetaDriverSettings {
  const defaults = defaultBetaDriverSettings();

  if (!raw) {
    return defaults;
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaults;
    }

    const record = parsed as Record<string, unknown>;
    const acknowledgedAt =
      typeof record.acknowledgedAt === 'string' ? record.acknowledgedAt : undefined;

    return {
      enabled: record.enabled === true,
      acknowledgedAt,
    };
  } catch {
    return defaults;
  }
}

export function serializeBetaDriverSettings(settings: BetaDriverSettings): string {
  return JSON.stringify({
    enabled: settings.enabled,
    acknowledgedAt: settings.acknowledgedAt,
  });
}

export function readBetaDriverSettings(): BetaDriverSettings {
  if (!import.meta.client) {
    return defaultBetaDriverSettings();
  }

  try {
    return parseBetaDriverSettings(localStorage.getItem(BETA_DRIVER_STORAGE_KEY));
  } catch {
    return defaultBetaDriverSettings();
  }
}

export function writeBetaDriverSettings(settings: BetaDriverSettings): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(BETA_DRIVER_STORAGE_KEY, serializeBetaDriverSettings(settings));
}
