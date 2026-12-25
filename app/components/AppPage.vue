<script setup lang="ts">
import type { HeaderBadge } from '~/utils/header-ui';
import type { ConnectionStatus } from '~/utils/connection-status';
import type { AppSectionId } from '~/utils/app-sections';
import { sectionDefinition } from '~/utils/app-sections';

const HEADER_SLOT_NAMES = ['subtitle', 'help', 'badge', 'secondary', 'primary'] as const;

const props = withDefaults(
  defineProps<{
    page: AppSectionId;
    subtitle?: string;
    help?: string | { menu?: string; text?: string; constraint?: string };
    badge?: HeaderBadge;
    connection?: ConnectionStatus;
    body?: 'scroll' | 'fill';
    scrolled?: boolean;
  }>(),
  {
    body: 'scroll',
  },
);

const section = computed(() => sectionDefinition(props.page));

const bodyEl = useTemplateRef<HTMLElement>('bodyEl');
const { scrolled: bodyScrolled, onScroll, reset } = useScrolledShadow(bodyEl);

const headerScrolled = computed(() => (props.body === 'fill' ? Boolean(props.scrolled) : bodyScrolled.value));

const bodyClass = computed(() => {
  if (props.body === 'fill') {
    return 'relative min-h-0 flex-1';
  }

  return 'min-h-0 flex-1 overflow-auto';
});

defineExpose({ scrollToTop: reset });
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <AppUnifiedPageHeader
      :title="section.label"
      :subtitle="subtitle"
      :help="help"
      :badge="badge"
      :connection="connection"
    >
      <template
        v-for="slotName in HEADER_SLOT_NAMES.filter((name) => $slots[name] && name !== 'subtitle')"
        :key="slotName"
        #[slotName]="slotProps"
      >
        <slot :name="slotName" v-bind="slotProps ?? {}" />
      </template>
      <template v-if="$slots.subtitle && !subtitle" #breadcrumb>
        <slot name="subtitle" />
      </template>
    </AppUnifiedPageHeader>

    <div
      ref="bodyEl"
      :class="bodyClass"
      @scroll.passive="onScroll"
    >
      <slot />
    </div>
  </div>
</template>
