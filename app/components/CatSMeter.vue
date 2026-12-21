<script setup lang="ts">
import { formatSMeterReadout, sMeterSegmentCount } from '~/utils/cat-tuning';

const props = defineProps<{
  signal: number | undefined;
  busy: boolean | undefined;
}>();

const activeCount = computed(() => sMeterSegmentCount(props.signal));
const readout = computed(() => formatSMeterReadout(props.signal, props.busy));
const meterId = useId();
const reported = computed(() => props.signal !== undefined);
</script>

<template>
  <div>
    <div
      v-if="reported"
      class="v4-cat-smeter"
      role="meter"
      :aria-valuemin="0"
      :aria-valuemax="13"
      :aria-valuenow="activeCount"
      :aria-valuetext="readout"
      :aria-labelledby="meterId"
    >
      <span
        v-for="index in 13"
        :key="index"
        class="v4-cat-smeter__seg"
        :class="index <= activeCount ? (index <= 9 ? 'v4-cat-smeter__seg--on-weak' : 'v4-cat-smeter__seg--on') : undefined"
      />
    </div>
    <p :id="meterId" class="mt-1 text-xs text-muted tabular-nums">{{ readout }}</p>
  </div>
</template>
