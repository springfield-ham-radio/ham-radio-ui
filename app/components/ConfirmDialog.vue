<script setup lang="ts">
const { pending, cancel, choose } = useConfirmDialog();

const modalOpen = computed({
  get: () => pending.value !== undefined,
  set: (open: boolean) => {
    if (!open) {
      cancel();
    }
  },
});

const cancelLabel = computed(() => pending.value?.cancelLabel ?? 'Cancel');

/** UModal would focus its close button first; move focus to the requested action instead. */
function focusInitialAction(event: Event): void {
  const options = pending.value;
  const id = options?.initialFocus ?? options?.actions.at(-1)?.id ?? 'cancel';
  const button = (event.target as HTMLElement | null)?.querySelector<HTMLElement>(
    `[data-confirm-action="${id}"]`,
  );

  if (button) {
    event.preventDefault();
    button.focus();
  }
}
</script>

<template>
  <UModal
    v-model:open="modalOpen"
    :title="pending?.title ?? ''"
    :ui="{ footer: 'justify-end gap-2' }"
    :content="{ onOpenAutoFocus: focusInitialAction }"
  >
    <template v-if="pending?.description || pending?.detail || pending?.error" #body>
      <div class="flex flex-col gap-3">
        <p v-if="pending.description" class="text-sm text-muted">
          {{ pending.description }}
        </p>
        <div
          v-if="pending.detail"
          class="flex items-start gap-3 rounded-lg border border-default bg-muted p-3 text-sm"
          data-test="confirm-dialog-detail"
        >
          <UIcon name="i-lucide-file-json" class="mt-0.5 size-5 shrink-0 text-muted" />
          <div class="min-w-0">
            <div class="font-medium text-highlighted">{{ pending.detail.name }}</div>
            <div v-if="pending.detail.meta" class="text-muted">{{ pending.detail.meta }}</div>
          </div>
        </div>
        <div
          v-if="pending.error"
          class="rounded-lg border border-error/40 bg-error/10 p-3 text-sm text-error"
          data-test="confirm-dialog-error"
        >
          <div class="flex items-start gap-2 font-medium">
            <UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0" />
            <span>{{ pending.error.title }}</span>
          </div>
          <p class="mt-2 whitespace-pre-wrap pl-6">{{ pending.error.message }}</p>
        </div>
      </div>
    </template>

    <template #footer>
      <UButton
        color="neutral"
        variant="outline"
        :label="cancelLabel"
        data-confirm-action="cancel"
        data-test="confirm-dialog-cancel"
        @click="cancel"
      />
      <UButton
        v-for="action in pending?.actions ?? []"
        :key="action.id"
        :color="action.color ?? 'neutral'"
        :variant="action.color === 'primary' ? 'solid' : 'outline'"
        :label="action.label"
        :data-test="`confirm-dialog-action-${action.id}`"
        :data-confirm-action="action.id"
        @click="choose(action.id)"
      />
    </template>
  </UModal>
</template>
