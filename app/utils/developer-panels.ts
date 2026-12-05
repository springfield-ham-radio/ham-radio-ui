import { landingFixtureActiveOnClient } from '~/utils/landing-fixture-guard';

/** @deprecated Legacy View-menu flag; migration only. */
export const LEGACY_DEVELOPER_MODE_STORAGE_KEY = 'ham-radio-developer-mode';

/** @deprecated Legacy Developer tools flag; migration only. */
export const LEGACY_DEVELOPER_TOOLS_STORAGE_KEY = 'ham-radio-developer-tools';

export const DEVELOPER_PANELS_STORAGE_KEY = 'ham-radio-developer-panels';

export interface DeveloperPanels {
  /** Main /driver module editor tab in the app header. */
  driverDevelopment: boolean;
  /** Radio card Driver tab (protocol inspector and menu capture). */
  radioDriver: boolean;
  radioHex: boolean;
  radioDebug: boolean;
  /** Top-level Sniffer tab in the app header (capture / bridge). */
  snifferTab: boolean;
  /** APRS sub-tab: serial reply, counters, and decoded lines. */
  aprsRawLog: boolean;
  /** CAT Control/Debug sub-tabs on the radio card (serial logging UI only; capture keeps running when off). */
  showDebugTabs: boolean;
}

export type DeveloperPanelKey = keyof DeveloperPanels;

/** Fresh installs and corrupt stored values keep every panel off. */
export function defaultDeveloperPanels(): DeveloperPanels {
  return {
    driverDevelopment: false,
    radioDriver: false,
    radioHex: false,
    radioDebug: false,
    snifferTab: false,
    aprsRawLog: false,
    showDebugTabs: false,
  };
}

/** Only an explicit JSON true turns a panel on. */
export function parseDeveloperPanelFlag(value: unknown): boolean {
  return value === true;
}

export function parseDeveloperPanels(raw: string | null): DeveloperPanels {
  const defaults = defaultDeveloperPanels();

  if (!raw) {
    return defaults;
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaults;
    }

    const record = parsed as Record<string, unknown>;

    return {
      driverDevelopment: parseDeveloperPanelFlag(record.driverDevelopment),
      radioDriver: parseDeveloperPanelFlag(record.radioDriver),
      radioHex: parseDeveloperPanelFlag(record.radioHex),
      radioDebug: parseDeveloperPanelFlag(record.radioDebug),
      snifferTab:
        parseDeveloperPanelFlag(record.snifferTab) || parseDeveloperPanelFlag(record.radioSniffer),
      aprsRawLog: parseDeveloperPanelFlag(record.aprsRawLog),
      showDebugTabs: parseDeveloperPanelFlag(record.showDebugTabs),
    };
  } catch {
    return defaults;
  }
}

export function serializeDeveloperPanels(panels: DeveloperPanels): string {
  return JSON.stringify({
    driverDevelopment: panels.driverDevelopment === true,
    radioDriver: panels.radioDriver === true,
    radioHex: panels.radioHex === true,
    radioDebug: panels.radioDebug === true,
    snifferTab: panels.snifferTab === true,
    /** @deprecated Kept in storage so older builds still see the flag. */
    radioSniffer: panels.snifferTab === true,
    aprsRawLog: panels.aprsRawLog === true,
    showDebugTabs: panels.showDebugTabs === true,
  });
}

function legacyDeveloperFlagOn(raw: string | null): boolean {
  return raw === '1';
}

function migrateDeveloperPanelsFromLegacy(): DeveloperPanels {
  if (typeof localStorage === 'undefined') {
    return defaultDeveloperPanels();
  }

  return {
    driverDevelopment: legacyDeveloperFlagOn(localStorage.getItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY)),
    radioDriver: legacyDeveloperFlagOn(localStorage.getItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY)),
    radioHex: false,
    radioDebug: false,
    snifferTab: false,
    aprsRawLog: false,
    showDebugTabs: false,
  };
}

export function readDeveloperPanels(): DeveloperPanels {
  if (!import.meta.client) {
    return defaultDeveloperPanels();
  }

  try {
    const existing = localStorage.getItem(DEVELOPER_PANELS_STORAGE_KEY);

    if (existing !== null) {
      return parseDeveloperPanels(existing);
    }

    const migrated = migrateDeveloperPanelsFromLegacy();
    if (!landingFixtureActiveOnClient()) {
      writeDeveloperPanels(migrated);
    }
    return migrated;
  } catch {
    return defaultDeveloperPanels();
  }
}

export function writeDeveloperPanels(panels: DeveloperPanels): void {
  if (!import.meta.client || landingFixtureActiveOnClient()) {
    return;
  }

  localStorage.setItem(DEVELOPER_PANELS_STORAGE_KEY, serializeDeveloperPanels(panels));
}