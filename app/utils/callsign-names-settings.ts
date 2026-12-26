export const CALLSIGN_NAMES_ENABLED_KEY = 'hbench.callsignNames.enabled';
export const CALLSIGN_NAMES_MAP_LABELS_KEY = 'hbench.callsignNames.mapLabels';
export const CALLSIGN_NAMES_HAMQTH_KEY = 'hbench.callsignNames.hamqth';

export interface CallsignNamesSettings {
  enabled: boolean;
  mapLabels: boolean;
  hamqth: boolean;
}

const DEFAULTS: CallsignNamesSettings = {
  enabled: false,
  mapLabels: false,
  hamqth: false,
};

function readBool(storage: Storage, key: string, fallback: boolean): boolean {
  const raw = storage.getItem(key);

  if (raw === 'true') {
    return true;
  }

  if (raw === 'false') {
    return false;
  }

  return fallback;
}

export function readCallsignNamesSettings(storage: Storage = localStorage): CallsignNamesSettings {
  const enabled = readBool(storage, CALLSIGN_NAMES_ENABLED_KEY, DEFAULTS.enabled);
  const mapLabels = readBool(storage, CALLSIGN_NAMES_MAP_LABELS_KEY, DEFAULTS.mapLabels);
  const hamqth = readBool(storage, CALLSIGN_NAMES_HAMQTH_KEY, DEFAULTS.hamqth);

  return {
    enabled,
    mapLabels: enabled ? mapLabels : false,
    hamqth: enabled ? hamqth : false,
  };
}

export function writeCallsignNamesSettings(storage: Storage, settings: CallsignNamesSettings): void {
  storage.setItem(CALLSIGN_NAMES_ENABLED_KEY, String(settings.enabled));
  storage.setItem(CALLSIGN_NAMES_MAP_LABELS_KEY, String(settings.enabled && settings.mapLabels));
  storage.setItem(CALLSIGN_NAMES_HAMQTH_KEY, String(settings.enabled && settings.hamqth));
}