<script setup lang="ts">
const { pending, cancel, discard } = useUnsavedMemoryConfirm();

const modalOpen = computed({
  get: () => pending.value !== undefined,
  set: (open: boolean) => {
    if (!open) {
      cancel();
    }
  },
});
</script>

<template>
  <UModal
    v-model:open="modalOpen"
    :title="pending?.title ?? ''"
    :description="pending?.description ?? undefined"
    :ui="{ footer: 'justify-end' }"
  >
    <template #footer>
      <UButton color="neutral" variant="outline" label="Cancel" @click="cancel" />
      <UButton color="error" :label="pending?.discardLabel ?? 'Discard'" @click="discard" />
    </template>
  </UModal>
</template>
