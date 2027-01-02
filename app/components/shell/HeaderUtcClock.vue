<script setup lang="ts">
import { useTimeDisplay } from '~/composables/useTimeDisplay';
import { useUtcClockNow } from '~/composables/useUtcClockNow';
import {
  formatHeaderUtc,
  headerClockMode,
  headerUtcAriaLabel,
  headerUtcDatetime,
  headerUtcTooltip,
} from '~/utils/header-utc-clock';

const props = defineProps<{
  headerWidth: number;
  hasActions: boolean;
}>();

const { headerClockSeconds, settings } = useTimeDisplay();
const { now } = useUtcClockNow();

const mode = computed(() => headerClockMode(props.headerWidth));

const showSeconds = computed(() => mode.value === 'full' && headerClockSeconds.value);

const digits = computed(() => formatHeaderUtc(now.value, showSeconds.value));

const datetime = computed(() => headerUtcDatetime(now.value));

const ariaLabel = computed(() => headerUtcAriaLabel(now.value, showSeconds.value));

const tooltipText = computed(() => headerUtcTooltip(now.value, settings.value));
</script>

<template>
  <div
    v-if="mode !== 'hidden'"
    class="v4-header-utc"
    data-test="header-utc-clock"
    data-tauri-drag-region
  >
    <div
      v-if="hasActions"
      class="v4-header-utc-divider"
      aria-hidden="true"
      data-tauri-drag-region
    />
    <UTooltip
      :text="tooltipText"
      :delay-duration="300"
      :content="{ side: 'bottom', align: 'end', sideOffset: 6, collisionPadding: 8 }"
    >
      <time
        class="v4-header-utc-readout"
        :datetime="datetime"
        aria-live="off"
        :aria-label="ariaLabel"
        data-tauri-drag-region
      >
        <span class="v4-header-utc-digits">{{ digits }}</span>
        <span class="v4-header-utc-suffix">UTC</span>
      </time>
    </UTooltip>
  </div>
</template>