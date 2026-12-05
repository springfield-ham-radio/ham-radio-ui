<script setup lang="ts">
import {
  connectionBadgeView,
  type ConnectionStatus,
} from '~/utils/connection-status';

const props = withDefaults(
  defineProps<{
    status: ConnectionStatus;
    variant?: 'default' | 'compact';
    size?: 'xs' | 'sm' | 'md';
    live?: boolean;
  }>(),
  {
    variant: 'default',
    size: 'sm',
    live: true,
  },
);

const view = computed(() => connectionBadgeView(props.status, props.variant));

const iconClass = computed(() =>
  view.value.spin ? 'animate-spin motion-reduce:animate-none' : undefined,
);
</script>

<template>
  <span class="inline-flex max-w-[14rem] min-w-0 items-center">
    <UTooltip :text="view.tooltip" :disabled="variant === 'default' && !view.tooltip">
      <UBadge
        v-if="variant === 'default'"
        :color="view.color"
        variant="subtle"
        :size="size"
        :icon="view.icon"
        :ui="{ leadingIcon: iconClass }"
        class="min-w-0 max-w-full"
        tabindex="-1"
      >
        <span :aria-live="live ? 'polite' : undefined" class="truncate">{{ view.text }}</span>
      </UBadge>
      <UBadge
        v-else
        :color="view.color"
        variant="subtle"
        :size="size"
        :icon="view.icon"
        :ui="{ leadingIcon: iconClass }"
        role="img"
        :aria-label="view.ariaLabel"
        tabindex="-1"
      >
        <span v-if="live" class="sr-only" role="status">{{ view.ariaLabel }}</span>
      </UBadge>
    </UTooltip>
  </span>
</template>