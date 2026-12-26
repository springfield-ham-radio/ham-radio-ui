import { createCallsignLookupEngine } from '~/utils/callsign-lookup';
import { clearCallsignNames, countCallsignNames } from '~/utils/callsign-names-db';
import {
  readCallsignNamesSettings,
  writeCallsignNamesSettings,
  type CallsignNamesSettings,
} from '~/utils/callsign-names-settings';

const ENGINE_KEY = 'callsign-lookup-engine';
const SETTINGS_REVISION_KEY = 'callsign-names-settings-revision';

export function useCallsignNames() {
  const engine = useState(ENGINE_KEY, () => createCallsignLookupEngine());
  const settingsRevision = useState(SETTINGS_REVISION_KEY, () => 0);

  const settings = computed(() => {
    void settingsRevision.value;
    return readCallsignNamesSettings(localStorage);
  });

  function bumpSettings(): void {
    settingsRevision.value += 1;
    engine.onSettingsChanged(readCallsignNamesSettings(localStorage));
  }

  function updateSettings(partial: Partial<CallsignNamesSettings>): void {
    const next = { ...readCallsignNamesSettings(localStorage), ...partial };

    if (!next.enabled) {
      next.mapLabels = false;
      next.hamqth = false;
    }

    writeCallsignNamesSettings(localStorage, next);
    bumpSettings();
  }

  async function clearCache(): Promise<void> {
    await clearCallsignNames();
    engine.entries.value = new Map();
  }

  async function cacheCount(): Promise<number> {
    return countCallsignNames();
  }

  return {
    settings,
    hamqthUnauthorized: engine.hamqthUnauthorized,
    requestVisible: (calls: readonly string[]) => engine.requestVisible(calls, settings.value),
    entryFor: engine.entryFor,
    refresh: (call: string) => engine.refresh(call, settings.value),
    clearCache,
    cacheCount,
    updateSettings,
    bumpSettings,
  };
}