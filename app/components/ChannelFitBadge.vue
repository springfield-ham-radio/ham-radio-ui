<script setup lang="ts">
import {
  channelFitBadgeIcon,
  channelFitBadgeLabel,
  channelFitBadgeState,
  channelFitTooltip,
  partitionChannelFindings,
  type ChannelValidationFinding,
} from '~/utils/channel-validation';

const props = defineProps<{
  findings: ChannelValidationFinding[];
}>();

const state = computed(() => channelFitBadgeState(props.findings));
const warningCount = computed(() => partitionChannelFindings(props.findings).warnings.length);
const label = computed(() => channelFitBadgeLabel(state.value, warningCount.value));
const icon = computed(() => channelFitBadgeIcon(state.value));
const tooltip = computed(() => channelFitTooltip(props.findings));
const color = computed(() => {
  switch (state.value) {
    case 'fits':
      return 'success' as const;
    case 'warnings':
      return 'warning' as const;
    default:
      return 'error' as const;
  }
});
</script>

<template>
  <UTooltip :text="tooltip">
    <UBadge
      :color="color"
      variant="subtle"
      size="sm"
      :icon="icon"
      :label="label"
      class="v4-channel-table-badge whitespace-nowrap"
    />
  </UTooltip>
</template>