import {
  readEmptyCatalogBannerDismissed,
  shouldShowEmptyCatalogBanner,
  writeEmptyCatalogBannerDismissed,
} from '~/utils/empty-catalog-banner';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';

export function useEmptyCatalogBanner() {
  const dismissed = useState('empty-catalog-banner-dismissed', () => readEmptyCatalogBannerDismissed());
  const { configurations, catalogLoaded } = useRadio();
  const { shellOpen, persisted } = useOnboarding();

  const catalogEmpty = computed(() => catalogLoaded.value && configurations.value.length === 0);

  const route = useRoute();
  const landingFixture = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));

  const alertOpen = computed(() => {
    if (landingFixture.value) {
      return false;
    }

    return shouldShowEmptyCatalogBanner({
      catalogEmpty: catalogEmpty.value,
      dismissed: dismissed.value,
      guideOpen: shellOpen.value,
      onboardingStatus: persisted.value?.status,
    });
  });

  watch(catalogEmpty, (empty) => {
    if (landingFixture.value) {
      return;
    }

    if (!empty && dismissed.value) {
      dismissed.value = false;
      writeEmptyCatalogBannerDismissed(false);
    }
  });

  function onAlertOpenChange(open: boolean): void {
    if (open || landingFixture.value) {
      return;
    }

    dismissed.value = true;
    writeEmptyCatalogBannerDismissed(true);
  }

  onMounted(() => {
    dismissed.value = readEmptyCatalogBannerDismissed();
  });

  return {
    alertOpen,
    onAlertOpenChange,
  };
}
