<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';
import type { FilterKind, FilterNetwork } from '~/utils/wavebench-filters';
import { FILTER_PRESETS } from '~/utils/wavebench-filters';
import { waveBenchPageHelp, type WaveBenchExperiment } from '~/utils/wavebench-page-help';

useHead({ title: 'WaveBench' });

const defaultPreset = FILTER_PRESETS[0]!;

const experiment = ref<WaveBenchExperiment>('filters');
const experimentItems: TabsItem[] = [
  { label: 'Filters', value: 'filters', icon: 'i-lucide-audio-waveform' },
  { label: 'AM / FM', value: 'modulation', icon: 'i-lucide-radio' },
];

const filterKind = ref<FilterKind>(defaultPreset.parameters.kind);
const filterTopology = ref<FilterNetwork>(defaultPreset.parameters.topology);

const topologyItems: TabsItem[] = [
  { label: 'RC · 1st order', value: 'rc' },
  { label: 'LC · Butterworth', value: 'lc' },
];

const pageHelp = computed(() => waveBenchPageHelp(experiment.value));
</script>

<template>
  <AppPage page="wavebench" body="fill" :help="pageHelp">
    <div class="flex h-full min-h-0 flex-col">
      <ContentToolbar background="canvas" data-test="wavebench-toolbar">
        <UTabs
          v-model="experiment"
          v-bind="pageNavPillsProps"
          :items="experimentItems"
          :ui="pageNavPillsUi"
        />
        <template #end>
          <UTabs
            v-if="experiment === 'filters' && filterKind !== 'band-pass'"
            v-model="filterTopology"
            v-bind="pageNavPillsProps"
            :items="topologyItems"
            :ui="pageNavPillsUi"
            data-test="wavebench-topology-tabs"
          />
          <UBadge
            v-else-if="experiment === 'filters'"
            label="Series RLC"
            color="neutral"
            variant="subtle"
            icon="i-lucide-circuit-board"
            data-test="wavebench-series-rlc-badge"
          />
        </template>
      </ContentToolbar>

      <div class="relative min-h-0 flex-1">
        <KeepAlive>
          <WaveBenchFilterLab
            v-if="experiment === 'filters'"
            :key="'filters'"
            v-model:kind="filterKind"
            v-model:topology="filterTopology"
            class="absolute inset-0"
          />
          <WaveBenchModulationLab
            v-else
            :key="'modulation'"
            class="absolute inset-0"
          />
        </KeepAlive>
      </div>
    </div>
  </AppPage>
</template>
