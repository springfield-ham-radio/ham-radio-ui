<script setup lang="ts">
import { computed } from 'vue';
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

const instant = computed(() => {
  if (props.value === null) {
    return undefined;
  }

  return parseTimeInstant(props.value);
});

const iso = computed(() => instant.value?.toISOString());

const label = computed((): string => {
  const value = props.value;

  if (value === null || !instant.value) {
    return '';
  }

  const input = value as TimeInput;
  const options = props.seconds ? { seconds: true as const } : undefined;

  if (props.variant === 'time') {
    return formatTime(input, options);
  }

  if (props.variant === 'date') {
    return formatDate(input, options);
  }

  return formatDateTime(input, options);
});
</script>

<template>
  <time v-if="iso" :datetime="iso">{{ label }}</time>
</template>