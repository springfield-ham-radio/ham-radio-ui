<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';
import { REFERENCE_SOURCES, REFERENCE_VERIFIED_ON } from '~/utils/reference-sources';

useHead({ title: 'Reference' });

const section = ref('phonetic');
const sectionItems: TabsItem[] = [
  { label: 'Phonetic', value: 'phonetic', icon: 'i-lucide-case-sensitive' },
  { label: 'Q signals', value: 'q-signals', icon: 'i-lucide-messages-square' },
  { label: 'Bands', value: 'bands', icon: 'i-lucide-chart-bar' },
  { label: 'Morse', value: 'morse', icon: 'i-lucide-audio-lines' },
];

const pageSubtitle = `Offline · verified ${REFERENCE_VERIFIED_ON}`;

const contentEl = useTemplateRef<HTMLElement>('contentEl');
const { scrolled, onScroll } = useScrolledShadow(contentEl);
</script>

<template>
  <AppPage
    page="reference"
    body="fill"
    :subtitle="pageSubtitle"
    :scrolled="scrolled"
    help="Offline operating reference. No radio needs to be selected, installed, or connected."
  >
    <div class="flex h-full min-h-0 flex-col">
      <ContentToolbar background="canvas" data-test="reference-section-toolbar">
        <UTabs
          v-model="section"
          v-bind="pageNavPillsProps"
          :items="sectionItems"
          :ui="pageNavPillsUi"
        />
      </ContentToolbar>

      <div
        ref="contentEl"
        class="min-h-0 flex-1 overflow-auto px-4 py-3"
        @scroll.passive="onScroll"
      >
        <ReferencePhonetic v-if="section === 'phonetic'" />
        <ReferenceQSignals v-else-if="section === 'q-signals'" />
        <ReferenceBandChart v-else-if="section === 'bands'" />
        <ReferenceMorse v-else />

        <details class="mt-6 rounded-lg border border-default px-3 py-2">
          <summary class="cursor-pointer text-xs font-medium text-highlighted">Sources</summary>
          <ul class="mt-2 space-y-1 text-xs text-muted">
            <li v-for="source in REFERENCE_SOURCES" :key="source.id">
              <ReferenceExternalLink :href="source.url">{{ source.title }}</ReferenceExternalLink>
              — {{ source.usedFor }}
            </li>
          </ul>
        </details>
      </div>
    </div>
  </AppPage>
</template>
