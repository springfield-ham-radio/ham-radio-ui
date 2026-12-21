<script setup lang="ts">
import type { MapNotPlottedItem } from '~/utils/map-page-status';

defineProps<{
  itemCount: number;
  items: readonly MapNotPlottedItem[];
}>();
</script>

<template>
  <UPopover v-if="itemCount > 0" :content="{ side: 'bottom', align: 'start' }">
    <UButton
      color="warning"
      variant="soft"
      size="sm"
      :label="itemCount > 1 ? `${itemCount} not plotted` : 'Not plotted'"
      trailing-icon="i-lucide-chevron-down"
      aria-haspopup="dialog"
    />
    <template #content>
      <ul class="v4-map-not-plotted-list flex max-w-sm flex-col gap-2 p-3">
        <li v-for="item in items" :key="item.key" class="text-sm">
          <p class="text-highlighted">{{ item.label }}</p>
          <NuxtLink :to="item.to" class="text-primary text-xs font-medium">
            {{ item.linkLabel }}
          </NuxtLink>
        </li>
      </ul>
    </template>
  </UPopover>
</template>
