<script setup lang="ts">
useHead({ title: 'Sniffer' });

const { panels } = useDeveloperPanels();
const router = useRouter();

watch(
  () => panels.value.snifferTab,
  (on) => {
    if (!on) {
      void router.replace('/');
    }
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="panels.snifferTab" class="flex h-full min-h-0 flex-col">
    <RadioSniffer />
  </div>
</template>
