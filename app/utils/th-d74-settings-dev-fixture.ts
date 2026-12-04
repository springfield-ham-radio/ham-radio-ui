import type { LoadedRadioConfig } from '~/utils/radio-catalog-db';
import { addToRadioFixtureConfig, addToRadioFixtureMemory } from '~/utils/add-to-radio-dev-radio';
import thD74MemoryMap from '../../test/fixtures/kenwood/th-d74-menu-sections.json' with { type: 'json' };

/** Model id for `?fixture=th-d74-settings` (TH-D74 menu map for settings UI screenshots). */
export const TH_D74_SETTINGS_FIXTURE_MODEL = 'dev-th-d74-settings';

export function thD74SettingsFixtureConfig(): LoadedRadioConfig {
  const base = addToRadioFixtureConfig();

  return {
    ...base,
    id: {
      ...base.id,
      model: TH_D74_SETTINGS_FIXTURE_MODEL,
      name: 'TH-D74',
      manufacturer: 'Kenwood',
    },
    memoryMap: thD74MemoryMap,
  };
}

export function thD74SettingsFixtureMemory(config: LoadedRadioConfig) {
  return addToRadioFixtureMemory(config);
}