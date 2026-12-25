<script setup lang="ts">
import type { RadioMemoryConfig, RadioMemoryMap, RadioSettings } from '@springfield/ham-radio-api';
import { formatCodecJson, type MemoryMapScope } from '~/utils/codec-display';
import { settingsWithoutChannelStructs } from '~/utils/codec-driver-view';

const props = defineProps<{
  memoryMap?: RadioMemoryMap;
  modelId?: string;
  scope: MemoryMapScope;
  decoded?: RadioSettings;
  contents?: Uint8Array;
  memoryConfig?: RadioMemoryConfig;
  imageReady: boolean;
}>();

defineEmits<{
  'open-channels': [];
}>();

const jsonOpen = ref(false);
const json = computed(() => (props.memoryMap ? formatCodecJson(props.memoryMap) : ''));

const emptySettings = computed(
  () => props.scope === 'settings' && props.memoryMap && settingsWithoutChannelStructs(props.memoryMap),
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden pt-3">
    <div v-if="scope === 'settings' || scope === 'channels'" class="mb-2 flex items-center justify-between gap-2">
      <p class="text-xs text-muted">
        Values from loaded image<span v-if="imageReady"> · read-only</span><span v-else> · load memory to decode values</span>
      </p>
      <UButton
        v-if="memoryMap"
        size="xs"
        color="neutral"
        variant="outline"
        icon="i-lucide-braces"
        label="View JSON"
        @click="jsonOpen = true"
      />
    </div>

    <p v-if="emptySettings" class="text-sm text-muted" data-test="driver-settings-empty">
      This driver maps no settings structs.
      <button type="button" class="text-primary underline" @click="$emit('open-channels')">Open Channels</button>
    </p>

    <p v-else-if="!memoryMap || memoryMap.structs.length === 0" class="text-sm text-muted">
      {{
        scope === 'channels'
          ? 'This radio has no channel memory map to display.'
          : 'This radio has no settings memory map to display.'
      }}
    </p>

    <RadioDriverSettingsMap
      v-else-if="scope === 'settings'"
      :memory-map="memoryMap"
      :model-id="modelId"
      :decoded="decoded"
      :contents="contents"
      :memory-config="memoryConfig"
    />
    <RadioDriverChannelsMap
      v-else
      :memory-map="memoryMap"
      :decoded="decoded"
      :contents="contents"
      :memory-config="memoryConfig"
    />

    <RadioDriverJsonDialog v-model:open="jsonOpen" :code="json" />
  </div>
</template>