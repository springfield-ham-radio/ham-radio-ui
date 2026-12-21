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
</script>

<template>
  <UTooltip :text="tooltip">
    <span class="v4-channel-table-badge inline-flex items-center gap-1 whitespace-nowrap">
      <UIcon :name="icon" class="size-3.5 shrink-0" aria-hidden="true" />
      <span>{{ label }}</span>
    </span>
  </UTooltip>
</template>