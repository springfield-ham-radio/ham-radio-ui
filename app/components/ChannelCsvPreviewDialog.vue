<script setup lang="ts">
import { CHANNEL_PACK_DIFF_PREVIEW_LIMIT } from '~/utils/channel-pack-import';
import { formatImportReportText, type DelimitedImportIssue } from '~/utils/delimited-text';
import type { LibraryImportPlan } from '~/utils/library-import';

const open = defineModel<boolean>('open', { required: true });

const props = defineProps<{
  plan: LibraryImportPlan;
  skipped: number;
  issues: DelimitedImportIssue[];
  validCount: number;
  sourceLabel: string;
  applying?: boolean;
}>();

const emit = defineEmits<{
  apply: [];
  mapColumns: [];
}>();

const toast = useToast();

const previewDiff = computed(() => props.plan.diff.slice(0, CHANNEL_PACK_DIFF_PREVIEW_LIMIT));
const hiddenDiffCount = computed(() => Math.max(0, props.plan.diff.length - CHANNEL_PACK_DIFF_PREVIEW_LIMIT));
const canApply = computed(() => props.validCount > 0);
const summaryLine = computed(() => {
  const skipped = props.skipped > 0 ? ` · ${props.skipped} skipped` : '';
  return `${props.plan.added} added · ${props.plan.updated} updated · ${props.plan.unchanged} unchanged${skipped}`;
});
const reportText = computed(() =>
  formatImportReportText({
    imported: props.validCount,
    skipped: props.skipped,
    issues: props.issues,
  }),
);

function diffPrefix(kind: 'add' | 'update'): string {
  return kind === 'add' ? '+' : '~';
}

function diffColor(kind: 'add' | 'update'): 'success' | 'warning' {
  return kind === 'add' ? 'success' : 'warning';
}

function apply(): void {
  if (!canApply.value) {
    return;
  }

  emit('apply');
}

async function copyReport(): Promise<void> {
  if (!reportText.value) {
    return;
  }

  try {
    await navigator.clipboard.writeText(reportText.value);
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
    title="CSV Import Preview"
    :description="sourceLabel"
    modal
    dismissible
    :ui="{ content: 'sm:max-w-2xl', footer: 'justify-end' }"
  >
    <template #body>
      <div class="space-y-4">
        <section class="space-y-2 rounded-lg ring-1 ring-default p-3">
          <p class="text-xs font-medium text-muted">{{ summaryLine }}</p>
          <p class="text-xs text-muted">Existing names and notes are preserved on updates.</p>
          <ul class="space-y-2 text-sm">
            <li v-for="(entry, index) in previewDiff" :key="`${entry.kind}-${entry.label}-${index}`">
              <div class="flex items-start gap-2">
                <UBadge :color="diffColor(entry.kind)" variant="subtle" class="mt-0.5 shrink-0 font-mono">
                  {{ diffPrefix(entry.kind) }}
                </UBadge>
                <span>
                  <span class="font-medium text-highlighted">{{ entry.label }}</span>
                  <span v-if="entry.summary" class="text-muted"> — {{ entry.summary }}</span>
                </span>
              </div>
            </li>
          </ul>
          <p v-if="hiddenDiffCount > 0" class="text-xs text-muted">and {{ hiddenDiffCount }} more</p>
        </section>
        <section v-if="issues.length > 0" class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs font-medium text-muted">Skipped rows</p>
            <UButton color="neutral" variant="outline" size="xs" label="Copy report" icon="i-lucide-clipboard" @click="copyReport" />
          </div>
          <div class="max-h-56 overflow-auto rounded-md border border-default">
            <table class="min-w-full text-left text-sm">
              <thead class="sticky top-0 bg-elevated text-xs text-muted uppercase">
                <tr>
                  <th class="px-3 py-2 font-medium">Line</th>
                  <th class="px-3 py-2 font-medium">Column</th>
                  <th class="px-3 py-2 font-medium">Problem</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(issue, index) in issues" :key="`${issue.line}-${issue.column}-${index}`">
                  <td class="border-t border-default px-3 py-2 tabular-nums">{{ issue.line }}</td>
                  <td class="border-t border-default px-3 py-2 font-mono text-xs">{{ issue.column ?? '—' }}</td>
                  <td class="border-t border-default px-3 py-2">{{ issue.reason }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </template>
    <template #footer="{ close }">
      <UButton color="neutral" variant="outline" label="Map columns…" @click="emit('mapColumns')" />
      <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
      <UButton color="primary" label="Apply" :disabled="!canApply" :loading="applying" @click="apply" />
    </template>
  </UModal>
</template>
