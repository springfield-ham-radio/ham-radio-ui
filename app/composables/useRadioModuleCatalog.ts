import { effectScope, type EffectScope } from 'vue';
import type { RadioModuleCatalogEntry } from '@springfield/ham-radio-registry';
import type { RadioCatalogRecord } from '~/utils/radio-catalog-db';
import { listRadioCatalogRecords } from '~/utils/radio-catalog-db';
import {
  betaCatalogFailureFromCause,
  fetchBetaModuleCatalog,
  fetchOfficialModuleCatalog,
  officialCatalogFailureFromCause,
  reconcileInstalledRadioModules,
  type OfficialModuleCatalogFailure,
} from '~/utils/radio-module-install';
import {
  type BetaDriverSettings,
  readBetaDriverSettings,
  writeBetaDriverSettings,
} from '~/utils/beta-driver-settings';
import { buildInstalledRadioListItems } from '~/utils/radio-module-listing';
import { isBetaDriverRecord } from '~/utils/radio-module-semver';

export const RADIO_MODULE_CATALOG_RECORDS_KEY = 'radio-module-catalog-records';

let reloadPromise: Promise<void> | undefined;
let catalogEffects: EffectScope | undefined;

/**
 * Shared installed-driver list and official catalog fetch used by Preferences → Drivers
 * and the global driver update banner.
 */
export function useRadioModuleCatalog() {
  const catalogRecords = useState<RadioCatalogRecord[]>(RADIO_MODULE_CATALOG_RECORDS_KEY, () => []);
  const catalogEntries = useState<RadioModuleCatalogEntry[]>('radio-module-catalog-entries', () => []);
  const catalogFailure = useState<OfficialModuleCatalogFailure | null>(
    'radio-module-catalog-failure',
    () => null,
  );
  const catalogLoading = useState('radio-module-catalog-loading', () => false);

  const betaSettings = useState<BetaDriverSettings>('radio-beta-driver-settings', () =>
    readBetaDriverSettings(),
  );
  const betaCatalogEntries = useState<RadioModuleCatalogEntry[]>('radio-module-beta-catalog-entries', () => []);
  const betaCatalogFailure = useState<OfficialModuleCatalogFailure | null>(
    'radio-module-beta-catalog-failure',
    () => null,
  );
  const betaCatalogLoading = useState('radio-module-beta-catalog-loading', () => false);

  const { configurations } = useRadio();

  const shouldFetchBeta = computed(
    () => betaSettings.value.enabled || catalogRecords.value.some(isBetaDriverRecord),
  );

  const installedListItems = computed(() =>
    buildInstalledRadioListItems(catalogRecords.value, catalogEntries.value, betaCatalogEntries.value, {
      showBeta: betaSettings.value.enabled,
    }),
  );

  async function refreshInstalledRadios(): Promise<void> {
    try {
      await reconcileInstalledRadioModules();
      catalogRecords.value = await listRadioCatalogRecords();
    } catch {
      catalogRecords.value = [];
    }
  }

  async function loadOfficialCatalog(): Promise<void> {
    catalogLoading.value = true;
    catalogFailure.value = null;

    try {
      const catalog = await fetchOfficialModuleCatalog();
      catalogEntries.value = catalog.modules;
    } catch (cause) {
      catalogEntries.value = [];
      catalogFailure.value = officialCatalogFailureFromCause(cause);
    } finally {
      catalogLoading.value = false;
    }
  }

  async function loadBetaCatalog(): Promise<void> {
    betaCatalogLoading.value = true;
    betaCatalogFailure.value = null;

    try {
      const catalog = await fetchBetaModuleCatalog();
      betaCatalogEntries.value = catalog.modules;
    } catch (cause) {
      betaCatalogEntries.value = [];
      betaCatalogFailure.value = betaCatalogFailureFromCause(cause);
    } finally {
      betaCatalogLoading.value = false;
    }
  }

  async function reload(): Promise<void> {
    if (reloadPromise) {
      await reloadPromise;
      return;
    }

    reloadPromise = (async () => {
      await Promise.all([refreshInstalledRadios(), loadOfficialCatalog()]);

      if (shouldFetchBeta.value) {
        await loadBetaCatalog();
      }
    })();
    await reloadPromise;
    reloadPromise = undefined;
  }

  function setBetaDriversEnabled(enabled: boolean, acknowledgedAt?: string): void {
    const next: BetaDriverSettings = {
      enabled,
      acknowledgedAt: acknowledgedAt ?? betaSettings.value.acknowledgedAt,
    };
    betaSettings.value = next;
    writeBetaDriverSettings(next);
  }

  if (!catalogEffects) {
    catalogEffects = effectScope(true);
    catalogEffects.run(() => {
      watch(
        () => betaSettings.value.enabled || catalogRecords.value.some(isBetaDriverRecord),
        (enabled, wasEnabled) => {
          if (enabled && !wasEnabled) {
            void loadBetaCatalog();
          }
        },
      );

      watch(configurations, () => {
        void refreshInstalledRadios();
      });
    });
  }

  return {
    catalogRecords,
    catalogEntries,
    catalogFailure,
    catalogLoading,
    betaSettings,
    betaCatalogEntries,
    betaCatalogFailure,
    betaCatalogLoading,
    installedListItems,
    refreshInstalledRadios,
    loadOfficialCatalog,
    loadBetaCatalog,
    reload,
    setBetaDriversEnabled,
  };
}
