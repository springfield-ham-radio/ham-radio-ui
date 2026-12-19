<script setup lang="ts">
import { prolificWindowsHint } from '~/utils/usb-serial-chipset';
import type { SerialPortHardware } from '~/utils/serial-port-info';
import { runtimePlatform } from '~/utils/runtime-platform';

const props = defineProps<{
  path: string | undefined;
  hardwareByPath?: Readonly<Record<string, SerialPortHardware>>;
}>();

const hint = computed(() => {
  const path = props.path;

  if (!path) {
    return undefined;
  }

  const hardware = props.hardwareByPath?.[path];

  return prolificWindowsHint(hardware, runtimePlatform());
});
</script>

<template>
  <p v-if="hint" class="mt-1 text-xs text-muted">
    {{ hint }}
  </p>
</template>