<script setup lang="ts">
import { diagnoseSerialError } from '~/utils/serial-connection-diagnosis';
import { openRadioWontConnectGuide } from '~/utils/docs-links';
import type { RadioErrorReport } from '~/utils/radio-error-report';
import type { SerialPortHardware } from '~/utils/serial-port-info';
import { runtimePlatform } from '~/utils/runtime-platform';

const props = defineProps<{
  report: RadioErrorReport;
  portHardware?: SerialPortHardware;
}>();

const diagnosis = computed(() =>
  diagnoseSerialError(props.report, {
    platform: runtimePlatform(),
    port: props.report.context.port,
    portHardware: props.portHardware,
  }),
);

function openGuide(): void {
  const anchor = diagnosis.value?.docAnchor;

  openRadioWontConnectGuide(anchor);
}
</script>

<template>
  <div v-if="diagnosis" class="mt-3 space-y-2 border-t border-default pt-3">
    <p class="text-sm font-medium text-highlighted">{{ diagnosis.title }}</p>
    <ol class="list-decimal space-y-1 pl-5 text-sm text-muted">
      <li v-for="(step, index) in diagnosis.steps" :key="index">{{ step }}</li>
    </ol>
    <UButton
      color="neutral"
      variant="link"
      size="sm"
      class="px-0"
      label="Troubleshooting guide"
      icon="i-lucide-book-open"
      @click="openGuide"
    />
  </div>
</template>