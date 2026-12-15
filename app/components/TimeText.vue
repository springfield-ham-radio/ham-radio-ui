<script setup lang="ts">
import { parseTimeInstant } from '~/utils/time-format';

const props = withDefaults(
  defineProps<{
    value: string | number | Date | null;
    variant?: 'datetime' | 'time' | 'date';
    seconds?: boolean;
  }>(),
  {
    variant: 'datetime',
    seconds: false,
  },
);

const { formatDate, formatDateTime, formatTime, tooltip } = useTimeFormat();

const parsed = computed(() => {
  if (props.value === null) {
    return undefined;
  }

  const instant = parseTimeInstant(props.value);

  if (!instant) {
    return undefined;
  }

  return { iso: instant.toISOString() };
});

const label = computed(() => {
  const row = parsed.value;

  if (!row) {
    return '';
  }

  const options = { seconds: props.seconds };

  if (props.variant === 'time') {
    return formatTime(props.value, options);
  }

  if (props.variant === 'date') {
    return formatDate(props.value, options);
  }

  return formatDateTime(props.value, options);
});

const tooltipText = computed(() => {
  if (!parsed.value || props.variant === 'date' || props.value === null) {
    return undefined;
  }

  return tooltip(props.value, { seconds: true });
});
</script>

<template>
  <UTooltip v-if="parsed && tooltipText" :text="tooltipText">
    <time :datetime="parsed.iso">{{ label }}</time>
  </UTooltip>
  <time v-else-if="parsed" :datetime="parsed.iso">{{ label }}</time>
</template>
