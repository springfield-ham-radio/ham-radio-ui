<script setup lang="ts">
import {
  formatSMeterReadout,
  SMETER_SCALE_TICKS,
  sMeterSegmentCount,
  sMeterSegmentTone,
  sMeterSegmentZone,
} from '~/utils/cat-tuning';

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
        :class="[
          `v4-cat-smeter__seg--zone-${sMeterSegmentZone(index)}`,
          sMeterSegmentTone(index, activeCount) ? `v4-cat-smeter__seg--${sMeterSegmentTone(index, activeCount)}` : undefined,
        ]"
      />
    </div>
    <div v-if="reported" class="v4-cat-smeter mt-1 text-center font-mono text-[10px] font-medium text-muted tabular-nums" aria-hidden="true">
      <span v-for="(tick, index) in SMETER_SCALE_TICKS" :key="index">{{ tick }}</span>
    </div>
    <p :id="meterId" class="mt-1 text-xs text-muted tabular-nums">{{ readout }}</p>
  </div>
</template>
