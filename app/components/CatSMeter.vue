<script setup lang="ts">
import { formatSMeterReadout, SMETER_SCALE_LABELS, sMeterSegmentCount, sMeterSegmentTone } from '~/utils/cat-tuning';

const props = defineProps<{
  signal: number | undefined;
  busy: boolean | undefined;
}>();

const activeCount = computed(() => sMeterSegmentCount(props.signal));
const readout = computed(() => formatSMeterReadout(props.signal, props.busy));
const meterId = useId();
const reported = computed(() => props.signal !== undefined);
const scaleEnds = computed(() => [SMETER_SCALE_LABELS[0], SMETER_SCALE_LABELS.at(-1)] as const);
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
        :class="sMeterSegmentTone(index, activeCount) ? `v4-cat-smeter__seg--${sMeterSegmentTone(index, activeCount)}` : undefined"
      />
    </div>
    <div v-if="reported" class="mt-1 flex justify-between text-[10px] font-medium text-muted">
      <span>{{ scaleEnds[0] }}</span>
      <span>S9</span>
      <span>{{ scaleEnds[1] }}</span>
    </div>
    <p :id="meterId" class="mt-1 text-xs text-muted tabular-nums">{{ readout }}</p>
  </div>
</template>