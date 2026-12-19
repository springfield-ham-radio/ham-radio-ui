<script setup lang="ts">
import { useImportReport } from '~/composables/useImportReport';

const { open, summary, reportText, closeImportReport } = useImportReport();
const toast = useToast();

async function copyReport(): Promise<void> {
  const text = reportText.value;

  if (!text) {
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    toast.add({
      title: 'Report copied',
      description: 'The import report is on the clipboard.',
      color: 'success',
      icon: 'i-lucide-clipboard-check',
    });
  } catch {
    toast.add({
      title: 'Could not copy report',
      description: 'Copy the table manually if the clipboard is blocked.',
      color: 'warning',
      icon: 'i-lucide-clipboard',
    });
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Import report"
    :description="
      summary
        ? `${summary.imported} imported, ${summary.skipped} skipped.`
        : 'Some rows could not be imported.'
    "
    :ui="{ content: 'sm:max-w-2xl' }"
    @update:open="(value) => !value && closeImportReport()"
  >
    <template #body>
      <div class="space-y-3">
        <div v-if="summary" class="grid grid-cols-2 gap-3 text-sm">
          <div class="rounded-md border border-default px-3 py-2">
            <p class="text-muted">Imported</p>
            <p class="text-lg font-semibold tabular-nums">{{ summary.imported }}</p>
          </div>
          <div class="rounded-md border border-default px-3 py-2">
            <p class="text-muted">Skipped</p>
            <p class="text-lg font-semibold tabular-nums">{{ summary.skipped }}</p>
          </div>
        </div>

        <div class="max-h-80 overflow-auto rounded-md border border-default">
          <table class="min-w-full text-left text-sm">
            <thead class="sticky top-0 bg-elevated text-xs text-muted uppercase">
              <tr>
                <th class="px-3 py-2 font-medium">Line</th>
                <th class="px-3 py-2 font-medium">Column</th>
                <th class="px-3 py-2 font-medium">Problem</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(issue, index) in summary?.issues ?? []" :key="`${issue.line}-${issue.column}-${index}`">
                <td class="border-t border-default px-3 py-2 tabular-nums">{{ issue.line }}</td>
                <td class="border-t border-default px-3 py-2 font-mono text-xs">{{ issue.column ?? '—' }}</td>
                <td class="border-t border-default px-3 py-2">{{ issue.reason }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="outline" label="Copy report" icon="i-lucide-clipboard" @click="copyReport" />
        <UButton color="primary" label="Close" @click="closeImportReport" />
      </div>
    </template>
  </UModal>
</template>
