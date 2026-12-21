<script setup lang="ts">
defineProps<{
  radioName: string;
  description?: string;
  loading?: boolean;
  showChoosePort?: boolean;
}>();

const emit = defineEmits<{
  connect: [];
  choosePort: [];
}>();
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
    <p v-if="description" class="text-sm text-muted">{{ description }}</p>
    <div class="flex flex-wrap items-center justify-center gap-2">
      <UButton
        icon="i-lucide-cable"
        color="primary"
        :label="`Connect ${radioName}`"
        :loading="loading"
        @click="emit('connect')"
      />
      <UButton
        v-if="showChoosePort"
        color="neutral"
        variant="outline"
        label="Choose port…"
        :disabled="loading"
        @click="emit('choosePort')"
      />
    </div>
  </div>
</template>