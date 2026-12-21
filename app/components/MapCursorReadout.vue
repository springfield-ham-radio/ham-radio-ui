<script setup lang="ts">
const readout = defineModel<string>({ default: '' });
</script>

<template>
  <output
    v-show="readout"
    class="v4-map-cursor-readout pointer-events-none absolute bottom-2 start-1/2 z-10 -translate-x-1/2 tabular-nums"
    aria-live="polite"
  >
    {{ readout }}
  </output>
</template>