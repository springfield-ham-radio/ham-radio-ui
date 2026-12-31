<script setup lang="ts">
import type { DriverDocumentHeaderStatus } from '~/utils/driver-document-state';

defineProps<{
  status: DriverDocumentHeaderStatus;
}>();
</script>

<template>
  <div v-if="!status.empty" class="flex min-w-0 flex-col gap-0.5" data-test="driver-document-status">
    <span class="truncate text-sm font-semibold text-highlighted">{{ status.name }}</span>
    <span class="truncate text-xs text-muted">{{ status.line }}</span>
  </div>
  <UBadge
    v-else
    label="No driver open"
    color="neutral"
    variant="subtle"
    size="sm"
    data-test="driver-document-empty"
  />
</template>
