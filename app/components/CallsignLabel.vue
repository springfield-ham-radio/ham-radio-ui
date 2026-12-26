<script setup lang="ts">
import { useCallsignNames } from '~/composables/useCallsignNames';

const props = defineProps<{
  callsign: string;
}>();

const { settings, entryFor } = useCallsignNames();

const label = computed(() => {
  if (!settings.value.enabled) {
    return undefined;
  }

  const entry = entryFor(props.callsign);

  return entry?.name?.trim() || undefined;
});
</script>

<template>
  <span v-if="label" class="truncate text-muted">{{ label }}</span>
</template>