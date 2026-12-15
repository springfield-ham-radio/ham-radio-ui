<script setup lang="ts">
import { parseTimeInstant, type TimeInput } from '~/utils/time-format';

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

  return { iso: instant.toISOString(), value: props.value as TimeInput };
});

const label = computed(() => {
  const row = parsed.value;

  if (!row) {
    return '';
  }

  const options = props.seconds ? { seconds: true as const } : undefined;

  if (props.variant === 'time') {
    return formatTime(row.value, options);
  }

  if (props.variant === 'date') {
    return formatDate(row.value, options);
  }

  return formatDateTime(row.value, options);
});
</script>

<template>
  <time v-if="parsed" :datetime="parsed.iso">{{ label }}</time>
</template>
