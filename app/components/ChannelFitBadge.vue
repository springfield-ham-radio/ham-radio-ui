<script setup lang="ts">
import {
  channelFitBadgeLabel,
  channelFitBadgeState,
  channelFitTooltip,
  type ChannelValidationFinding,
} from '~/utils/channel-validation';

const props = defineProps<{
  findings: ChannelValidationFinding[];
}>();

const state = computed(() => channelFitBadgeState(props.findings));
const label = computed(() => channelFitBadgeLabel(state.value));
const tooltip = computed(() => channelFitTooltip(props.findings));
const color = computed(() => {
  if (state.value === 'fits') {
    return 'success' as const;
  }

  if (state.value === 'warnings') {
    return 'warning' as const;
  }

  return 'error' as const;
});
</script>

<template>
  <UTooltip :text="tooltip">
    <UBadge :color="color" variant="subtle" size="sm" :label="label" />
  </UTooltip>
</template>
