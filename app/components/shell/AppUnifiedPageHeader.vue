<script setup lang="ts">
import {
  CONNECTION_BADGE_COMPACT_BELOW_PX,
  HEADER_ACTION_COMPACT_BELOW_PX,
  type ConnectionStatus,
} from '~/utils/connection-status';
import { useElementSize } from '@vueuse/core';
import type { HeaderBadge } from '~/utils/header-ui';

const props = defineProps<{
  title: string;
  subtitle?: string;
  help?: string | { menu?: string; text?: string; constraint?: string };
  badge?: HeaderBadge;
  connection?: ConnectionStatus;
}>();

const { headerClock } = useTimeDisplay();

const root = useTemplateRef<HTMLElement>('root');
const actions = useTemplateRef<HTMLElement>('actions');
const { width } = useElementSize(root);
const { width: actionsWidth } = useElementSize(actions);

const compactPrimaryAction = computed(() => width.value > 0 && width.value < CONNECTION_BADGE_COMPACT_BELOW_PX);
const compactSecondaryAction = computed(
  () => width.value > 0 && width.value < HEADER_ACTION_COMPACT_BELOW_PX,
);
</script>

<template>
  <header
    ref="root"
    class="v4-unified-header flex shrink-0 items-center justify-between gap-3 border-b border-default px-4"
    data-test="unified-page-header"
    data-tauri-drag-region
  >
    <div class="flex min-w-0 flex-1 items-center gap-2">
      <h1 class="truncate text-base font-semibold tracking-tight text-highlighted">
        {{ title }}
      </h1>
      <span v-if="subtitle" class="v4-page-subtitle-pill">{{ subtitle }}</span>
      <slot name="breadcrumb" />
      <slot name="help">
        <HelpTooltip
          v-if="help"
          class="v4-header-help"
          v-bind="typeof help === 'string' ? { text: help } : help"
        />
      </slot>
      <slot name="badge">
        <ConnectionStatusBadge
          v-if="connection"
          :status="connection"
          variant="compact"
          size="sm"
        />
        <UBadge
          v-else-if="badge"
          :label="badge.label"
          :color="badge.color"
          variant="subtle"
          size="sm"
          :icon="badge.icon"
        />
      </slot>
    </div>
    <div class="flex shrink-0 items-center" data-tauri-drag-region>
      <div ref="actions" class="v4-no-drag flex shrink-0 items-center gap-2">
        <slot name="secondary" :compact="compactSecondaryAction" />
        <slot name="primary" :compact="compactPrimaryAction" />
      </div>
      <HeaderUtcClock
        v-if="headerClock"
        :header-width="width"
        :has-actions="actionsWidth > 0"
      />
    </div>
  </header>
</template>