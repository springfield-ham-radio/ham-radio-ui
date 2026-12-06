import { isStrictSemverVersion } from '~/utils/radio-module-semver';

export const WHATS_NEW_STORAGE_KEY = 'ham-radio-whats-new';

export interface WhatsNewSettings {
  lastSeenVersion?: string;
}

export function defaultWhatsNewSettings(): WhatsNewSettings {
  return {
    lastSeenVersion: undefined,
  };
}

export function parseWhatsNewSettings(raw: string | null): WhatsNewSettings {
  const defaults = defaultWhatsNewSettings();

  if (!raw) {
    return defaults;
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaults;
    }

    const record = parsed as Record<string, unknown>;
    const rawLastSeen = record.lastSeenVersion;
    const lastSeenVersion =
      typeof rawLastSeen === 'string' && isStrictSemverVersion(rawLastSeen) ? rawLastSeen.trim() : undefined;

    return { lastSeenVersion };
  } catch {
    return defaults;
  }
}

export function serializeWhatsNewSettings(settings: WhatsNewSettings): string {
  return JSON.stringify({
    lastSeenVersion: settings.lastSeenVersion,
  });
}

export function readWhatsNewSettings(): WhatsNewSettings {
  if (!import.meta.client) {
    return defaultWhatsNewSettings();
  }

  try {
    return parseWhatsNewSettings(localStorage.getItem(WHATS_NEW_STORAGE_KEY));
  } catch {
    return defaultWhatsNewSettings();
  }
}

export function writeWhatsNewSettings(settings: WhatsNewSettings): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(WHATS_NEW_STORAGE_KEY, serializeWhatsNewSettings(settings));
}
