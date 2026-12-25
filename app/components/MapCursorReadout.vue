<script setup lang="ts">
defineProps<{
  readout: string;
}>();
</script>

<template>
  <output v-if="readout" class="v4-map-cursor-readout v4-map-surface" data-test="map-cursor-readout">
    {{ readout }}
  </output>
</template>
