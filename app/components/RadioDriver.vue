<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import type { RadioMemoryMap } from '@springfield/ham-radio-api';
import { filterMemoryConfig, filterMemoryMap } from '~/utils/codec-display';
import { formatProtocolJson, formatSerialSummary } from '~/utils/protocol-display';
import { memoryMapFromConfig } from '~/utils/radio-catalog-db';
import { useDriverCodecImage } from '~/composables/useDriverCodecImage';

const props = defineProps<{
  modelId?: string;
}>();

const route = useRoute();

const { configurations, activeRadioId, driverFirmwareLine } = useRadio();
const resolvedModelId = computed(() => props.modelId ?? activeRadioId.value?.model);
const hasRadio = computed(() => Boolean(resolvedModelId.value));
const { selectedConfig, memoryConfig, contents, decoded, imageReady } = useDriverCodecImage(resolvedModelId);

const driverTab = ref('read');
const viewMode = ref<'diagram' | 'json'>('diagram');
const copying = ref(false);
const toast = useToast();

watch(
  () => route.query.driverTab,
  (tab) => {
    if (tab === 'read' || tab === 'write' || tab === 'channels' || tab === 'settings' || tab === 'menu-capture') {
      driverTab.value = tab;
    }
  },
  { immediate: true },
);

const driverItems = computed<TabsItem[]>(() => [
  { label: 'Read', icon: 'i-hambench-radio-read', slot: 'read' as const, value: 'read' },
  { label: 'Write', icon: 'i-hambench-radio-write', slot: 'write' as const, value: 'write' },
  { label: 'Channels', icon: 'i-lucide-list', slot: 'channels' as const, value: 'channels' },
  { label: 'Settings', icon: 'i-lucide-sliders-horizontal', slot: 'settings' as const, value: 'settings' },
  { label: 'Menu capture', icon: 'i-lucide-waypoints', slot: 'menu-capture' as const, value: 'menu-capture' },
]);

const showProtocolViewToggle = computed(
  () => driverTab.value === 'read' || driverTab.value === 'write',
);

const viewItems = computed<TabsItem[]>(() => [
  {
    label: driverTab.value === 'read' || driverTab.value === 'write' ? 'Diagram' : 'Map',
    icon: 'i-lucide-waypoints',
    value: 'diagram',
  },
  { label: 'JSON', icon: 'i-lucide-braces', value: 'json' },
]);

const serialSummary = computed(() => {
  return selectedConfig.value ? formatSerialSummary(selectedConfig.value.serialConfig) : undefined;
});

const readSteps = computed(() => selectedConfig.value?.readMemory ?? []);
const writeSteps = computed(() => selectedConfig.value?.writeMemory ?? []);
const memoryMap = computed<RadioMemoryMap | undefined>(() => {
  return selectedConfig.value ? memoryMapFromConfig(selectedConfig.value) : undefined;
});
const channelsMap = computed(() => (memoryMap.value ? filterMemoryMap(memoryMap.value, 'channels') : undefined));
const settingsMap = computed(() => (memoryMap.value ? filterMemoryMap(memoryMap.value, 'settings') : undefined));
const channelsMemoryConfig = computed(() => filterMemoryConfig(selectedConfig.value?.memoryConfig, 'channels'));
const settingsMemoryConfig = computed(() => filterMemoryConfig(selectedConfig.value?.memoryConfig, 'settings'));

const currentJson = computed(() => {
  if (driverTab.value === 'channels') {
    return '';
  }

  if (driverTab.value === 'settings') {
    return '';
  }

  const steps = driverTab.value === 'write' ? writeSteps.value : readSteps.value;
  return formatProtocolJson(steps);
});

const jsonEmpty = computed(() => {
  const steps = driverTab.value === 'write' ? writeSteps.value : readSteps.value;
  return steps.length === 0;
});

async function copyJson(): Promise<void> {
  copying.value = true;

  try {
    await navigator.clipboard.writeText(currentJson.value);
    toast.add({
      title: 'Copied JSON',
      color: 'success',
      icon: 'i-lucide-check',
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not copy to the clipboard';
    toast.add({
      title: 'Copy failed',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    copying.value = false;
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden pt-2">
    <RadioMemoryEmpty v-if="!hasRadio" />
    <p v-else-if="!selectedConfig" class="pt-2 text-sm text-muted">
      No driver configuration is installed for this radio.
    </p>

    <template v-else>
      <div class="flex shrink-0 items-center justify-between gap-2">
        <UTabs
          v-model="driverTab"
          color="neutral"
          variant="pill"
          size="sm"
          :items="driverItems"
          :content="false"
          class="w-auto"
          :ui="{
            list: 'w-auto',
            trigger: 'grow-0',
          }"
        />
        <div v-if="driverTab !== 'menu-capture' && showProtocolViewToggle" class="flex items-center gap-2">
          <UTabs
            v-model="viewMode"
            :items="viewItems"
            :content="false"
            color="neutral"
            variant="pill"
            size="xs"
            class="w-auto"
            :ui="{ list: 'w-auto', trigger: 'grow-0' }"
          />
          <UButton
            v-if="viewMode === 'json'"
            icon="i-lucide-copy"
            color="neutral"
            variant="outline"
            size="xs"
            label="Copy"
            :loading="copying"
            :disabled="jsonEmpty"
            @click="copyJson"
          />
        </div>
      </div>

      <p v-if="driverFirmwareLine" class="shrink-0 pt-2 text-center text-xs text-muted">
        {{ driverFirmwareLine }}
      </p>

      <RadioMenuCapture v-if="driverTab === 'menu-capture'" @close="driverTab = 'read'" />
      <RadioDriverProtocolPanel
        v-else-if="driverTab === 'read'"
        :protocol="readSteps"
        :memory-config="selectedConfig.memoryConfig"
        :serial-summary="serialSummary"
        :view-mode="viewMode"
      />
      <RadioDriverProtocolPanel
        v-else-if="driverTab === 'write'"
        :protocol="writeSteps"
        :memory-config="selectedConfig.memoryConfig"
        :serial-summary="serialSummary"
        :view-mode="viewMode"
      />
      <RadioDriverCodecPanel
        v-else-if="driverTab === 'channels'"
        :memory-map="channelsMap"
        :model-id="resolvedModelId"
        scope="channels"
        :decoded="decoded"
        :contents="contents"
        :memory-config="channelsMemoryConfig"
        :image-ready="imageReady"
      />
      <RadioDriverCodecPanel
        v-else-if="driverTab === 'settings'"
        :memory-map="settingsMap"
        :model-id="resolvedModelId"
        scope="settings"
        :decoded="decoded"
        :contents="contents"
        :memory-config="settingsMemoryConfig"
        :image-ready="imageReady"
        @open-channels="driverTab = 'channels'"
      />
    </template>
  </div>
</template>