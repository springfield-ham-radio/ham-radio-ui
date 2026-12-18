<script setup lang="ts">
import { APP_NAME } from '~/utils/app-name';

const { pendingUpdateNotes, pendingUpdateNotesOpen, applyUpdateAndRelaunch } = useAppUpdater();

const modalOpen = computed({
  get: () => pendingUpdateNotesOpen.value,
  set: (open: boolean) => {
    pendingUpdateNotesOpen.value = open;
  },
});

const title = computed(() => {
  const version = pendingUpdateNotes.value?.version;
  return version ? `${APP_NAME} ${version}` : APP_NAME;
});
</script>

<template>
  <UModal v-model:open="modalOpen" :title="title" :ui="{ footer: 'justify-end', content: 'sm:max-w-lg' }">
    <template #body>
      <ul class="list-disc space-y-2 pl-5 text-sm text-muted">
        <li
          v-for="(item, index) in pendingUpdateNotes?.bullets ?? []"
          :key="`${pendingUpdateNotes?.version ?? 'pending'}-${index}`"
        >
          {{ item }}
        </li>
      </ul>
    </template>
    <template #footer="{ close }">
      <UButton color="neutral" variant="outline" label="Close" @click="close" />
      <UButton color="primary" label="Restart" icon="i-lucide-rotate-cw" @click="applyUpdateAndRelaunch" />
    </template>
  </UModal>
</template>
