import type { LoadedRadioConfig } from '~/utils/radio-catalog-db';
import { addToRadioFixtureConfig, addToRadioFixtureMemory } from '~/utils/add-to-radio-dev-radio';
import type { RadioProgram } from '@springfield/ham-radio-api';

/** Catalog model id for the landing-page TM-D710A guest card (dev-only). */
export const LANDING_TM_D710_FIXTURE_MODEL = 'kenwood-tm-d710a';

/**
 * UV-5R stand-in memory map with TM-D710A identity for marketing screenshots.
 * Only used when `?fixture=landing` and the real module is not installed.
 */
export function landingTmD710FixtureConfig(): LoadedRadioConfig {
  const base = addToRadioFixtureConfig();

  return {
    ...base,
    id: {
      ...base.id,
      model: LANDING_TM_D710_FIXTURE_MODEL,
      name: 'TM-D710A',
      manufacturer: 'Kenwood',
    },
    capabilities: {
      ...(base.capabilities ?? {}),
      aprsReceive: true,
    },
  };
}

export function landingTmD710FixtureMemory(config: LoadedRadioConfig): {
  memory: Uint8Array;
  program: RadioProgram;
} {
  return addToRadioFixtureMemory(config);
}