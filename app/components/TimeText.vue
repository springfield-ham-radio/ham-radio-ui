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

const { formatDate, formatDateTime, formatTime } = useTimeFormat();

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
</script>

<template>
  <time v-if="parsed" :datetime="parsed.iso">{{ label }}</time>
</template>
