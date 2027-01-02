<script setup lang="ts">
export interface DuplicateSlideoverEntry {
  id: string;
  label: string;
  sublabel?: string;
  removable: boolean;
}

const props = defineProps<{
  open: boolean;
  title: string;
  description?: string;
  groups: Array<{
    key: string;
    signature?: string;
    entries: DuplicateSlideoverEntry[];
  }>;
  selectedIds: Set<string>;
}>();

const emit = defineEmits<{
  'update:open': [boolean];
  'update:selectedIds': [Set<string>];
  remove: [];
}>();

function toggleEntry(id: string, checked: boolean): void {
  const next = new Set(props.selectedIds);

  if (checked) {
    next.add(id);
  } else {
    next.delete(id);
  }

  emit('update:selectedIds', next);
}
</script>

<template>
  <USlideover
    :open="open"
    :title="title"
    :description="description"
    :ui="{ content: 'max-w-lg' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <template v-if="groups.length === 0">
        <p class="text-sm text-muted">No duplicate channels were found in this scope.</p>
      </template>

      <div v-else class="space-y-4">
        <section v-for="group in groups" :key="group.key" class="rounded-lg border border-default">
          <header class="border-b border-default bg-elevated/60 px-3 py-2 text-xs font-medium text-highlighted">
            {{ group.signature ?? 'Matching RX/TX frequency and tones' }}
          </header>
          <ul class="divide-y divide-default">
            <li v-for="entry in group.entries" :key="entry.id" class="flex items-start gap-3 px-3 py-2">
              <UCheckbox
                :model-value="selectedIds.has(entry.id)"
                :disabled="!entry.removable"
                :aria-label="`Select ${entry.label}`"
                @update:model-value="(checked) => toggleEntry(entry.id, checked === true)"
              />
              <div class="min-w-0 flex-1">
                <p class="font-medium text-highlighted">{{ entry.label }}</p>
                <p v-if="entry.sublabel" class="text-xs text-muted">{{ entry.sublabel }}</p>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" label="Close" @click="emit('update:open', false)" />
        <UButton
          color="error"
          label="Remove selected"
          icon="i-lucide-trash-2"
          :disabled="selectedIds.size === 0"
          @click="emit('remove')"
        />
      </div>
    </template>
  </USlideover>
</template>
