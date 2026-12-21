<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';

defineProps<{
  selectedLabel: string;
  qslMenuItems: DropdownMenuItem[][];
  deleting?: boolean;
}>();

const emit = defineEmits<{
  'export-adif': [];
  delete: [];
  dismiss: [];
}>();
</script>

<template>
  <div
    role="region"
    aria-live="polite"
    aria-label="Bulk contact actions"
    class="v4-log-bulk-bar pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
  >
    <div
      class="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-full border border-default bg-elevated px-4 py-2 shadow-lg"
    >
      <span class="text-sm font-medium text-highlighted tabular-nums">{{ selectedLabel }}</span>
      <span class="hidden h-4 w-px bg-default sm:inline" aria-hidden="true" />
      <UButton
        icon="i-lucide-file-down"
        color="neutral"
        variant="outline"
        size="sm"
        label="Export ADIF"
        @click="emit('export-adif')"
      />
      <UDropdownMenu :items="qslMenuItems" :content="{ align: 'start' }">
        <UButton
          label="Mark QSL"
          color="neutral"
          variant="outline"
          size="sm"
          trailing-icon="i-lucide-chevron-down"
        />
      </UDropdownMenu>
      <UButton
        icon="i-lucide-trash-2"
        color="error"
        variant="outline"
        size="sm"
        label="Delete"
        :loading="deleting"
        @click="emit('delete')"
      />
      <UButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="sm"
        square
        aria-label="Clear selection"
        @click="emit('dismiss')"
      />
    </div>
  </div>
</template>
