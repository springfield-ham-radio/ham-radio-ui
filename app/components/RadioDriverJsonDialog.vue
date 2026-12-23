<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false });

defineProps<{
  code: string;
}>();

const copying = ref(false);
const toast = useToast();

async function copy(code: string): Promise<void> {
  copying.value = true;

  try {
    await navigator.clipboard.writeText(code);
    toast.add({ title: 'Copied JSON', color: 'success', icon: 'i-lucide-check' });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not copy to the clipboard';
    toast.add({ title: 'Copy failed', description: message, color: 'error', icon: 'i-lucide-circle-alert' });
  } finally {
    copying.value = false;
  }
}
</script>

<template>
  <UModal v-model:open="open">
    <template #content>
      <div class="flex max-h-[80vh] flex-col gap-3 p-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-highlighted">Memory map JSON</h2>
          <UButton
            icon="i-lucide-copy"
            label="Copy"
            size="xs"
            color="neutral"
            variant="outline"
            :loading="copying"
            @click="copy(code)"
          />
        </div>
        <JsonCode :code="code" class="min-h-0 flex-1 overflow-auto rounded-lg bg-default ring-1 ring-default" />
      </div>
    </template>
  </UModal>
</template>