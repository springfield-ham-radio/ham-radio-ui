<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';
import { waveBenchPageHelp, type WaveBenchExperiment } from '~/utils/wavebench-page-help';

useHead({ title: 'WaveBench' });

const experiment = ref<WaveBenchExperiment>('filters');
const experimentItems: TabsItem[] = [
  { label: 'Filters', value: 'filters', icon: 'i-lucide-audio-waveform' },
  { label: 'AM / FM', value: 'modulation', icon: 'i-lucide-radio' },
];

const pageHelp = computed(() => waveBenchPageHelp(experiment.value));
</script>

<template>
  <AppPage page="wavebench" body="fill" :help="pageHelp">
    <template #nav>
      <UTabs
        v-model="experiment"
        v-bind="pageNavPillsProps"
        :items="experimentItems"
        :ui="pageNavPillsUi"
      />
    </template>

    <div class="absolute inset-0 overflow-hidden">
      <KeepAlive>
        <WaveBenchFilterLab
          v-if="experiment === 'filters'"
          :key="'filters'"
          class="absolute inset-0"
        />
        <WaveBenchModulationLab
          v-else
          :key="'modulation'"
          class="absolute inset-0"
        />
      </KeepAlive>
    </div>
  </AppPage>
</template>