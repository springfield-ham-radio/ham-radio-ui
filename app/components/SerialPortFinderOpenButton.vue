<script setup lang="ts">
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

const props = withDefaults(
  defineProps<{
    mode: 'picker' | 'preferences';
    disabled?: boolean;
    size?: 'sm' | 'md' | 'xs';
  }>(),
  {
    disabled: false,
    size: 'sm',
  },
);

const emit = defineEmits<{
  'port-selected': [path: string];
  'preferences-updated': [];
}>();

const finderOpen = shallowRef(false);

function onPortSelected(path: string): void {
  emit('port-selected', path);
}

function onPreferencesUpdated(): void {
  emit('preferences-updated');
}
</script>

<template>
  <template v-if="isTauriRuntime()">
    <UTooltip text="Find port by unplugging and replugging USB">
      <UButton
        label="Find port…"
        color="neutral"
        variant="outline"
        :size="size"
        :disabled="disabled"
        @click="finderOpen = true"
      />
    </UTooltip>
    <SerialPortFinderDialog
      v-model:open="finderOpen"
      :mode="mode"
      @port-selected="onPortSelected"
      @preferences-updated="onPreferencesUpdated"
    />
  </template>
</template>