import { markRaw } from 'vue';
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
  const engine = useState(ENGINE_KEY, () => markRaw(createCallsignLookupEngine()));
  const settingsRevision = useState(SETTINGS_REVISION_KEY, () => 0);

  const settings = computed(() => {
    void settingsRevision.value;
    return readCallsignNamesSettings(localStorage);
  });

  function bumpSettings(): void {
    settingsRevision.value += 1;
    engine.value.onSettingsChanged(readCallsignNamesSettings(localStorage));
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
    engine.value.entries.value = new Map();
  }

  async function cacheCount(): Promise<number> {
    return countCallsignNames();
  }

  return {
    settings,
    hamqthUnauthorized: engine.value.hamqthUnauthorized,
    requestVisible: (calls: readonly string[]) => engine.value.requestVisible(calls, settings.value),
    entryFor: (call: string) => engine.value.entryFor(call),
    refresh: (call: string) => engine.value.refresh(call, settings.value),
    clearCache,
    cacheCount,
    updateSettings,
    bumpSettings,
  };
}