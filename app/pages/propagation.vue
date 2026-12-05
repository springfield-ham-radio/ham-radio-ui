<script setup lang="ts">
import { openExternalUrl } from '~/utils/open-external-url';
import {
  PROPAGATION_PAGE_HELP,
  propagationPageStatusLine,
} from '~/utils/propagation-page-status';
import { getSolarConditions, type SolarConditions } from '~/utils/propagation-solar';

useHead({ title: 'Propagation' });

const conditions = ref<SolarConditions | undefined>();
const loading = ref(false);
const error = ref<string | undefined>();

const pageSubtitle = computed(() =>
  propagationPageStatusLine({
    loading: loading.value,
    error: error.value,
    conditions: conditions.value,
  }),
);

async function refresh(force = false): Promise<void> {
  loading.value = true;
  error.value = undefined;

  try {
    conditions.value = await getSolarConditions({ force });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Unknown NOAA fetch error';
    error.value = message;
  } finally {
    loading.value = false;
  }
}

function openNoaa(): void {
  void openExternalUrl('https://www.swpc.noaa.gov/');
}

onMounted(() => {
  void refresh(false);
});
</script>

<template>
  <AppPage page="propagation" body="scroll" :subtitle="pageSubtitle" :help="PROPAGATION_PAGE_HELP">
    <template #secondary>
      <UButton
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="outline"
        size="md"
        label="Refresh"
        :loading="loading"
        @click="refresh(true)"
      />
    </template>

    <div class="flex flex-col gap-4 px-4 py-3">
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="Could not load solar conditions"
        :description="error"
      />

      <PropagationAntennaPanel />

      <PropagationSolarPanel :conditions="conditions" :loading="loading" />

      <PropagationBandChart :solar-flux="conditions?.solarFlux" :k-index="conditions?.kIndex" />

      <p class="shrink-0 pb-2 text-[11px] text-muted">
        Solar indices from
        <button
          type="button"
          class="underline decoration-dotted underline-offset-2 hover:text-default"
          @click="openNoaa"
        >
          NOAA SWPC
        </button>.
        Band openings are local estimates from SFI and K, not a circuit forecast.
      </p>
    </div>
  </AppPage>
</template>