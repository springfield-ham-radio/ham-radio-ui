<script setup lang="ts">
import type { HeaderBadge } from '~/utils/header-ui';
import type { AppSectionId } from '~/utils/app-sections';
import { sectionDefinition } from '~/utils/app-sections';

const HEADER_SLOT_NAMES = ['subtitle', 'help', 'badge', 'secondary', 'primary', 'nav'] as const;

type HeaderSlotName = (typeof HEADER_SLOT_NAMES)[number];

const props = withDefaults(
  defineProps<{
    page: AppSectionId;
    subtitle?: string;
    help?: string | { menu?: string; text?: string; constraint?: string };
    badge?: HeaderBadge;
    body?: 'scroll' | 'fill';
    scrolled?: boolean;
  }>(),
  {
    body: 'scroll',
  },
);

const slots = defineSlots<{
  default(): unknown;
  subtitle?(): unknown;
  help?(): unknown;
  badge?(p: { compact: boolean }): unknown;
  secondary?(p: { compact: boolean }): unknown;
  primary?(p: { compact: boolean }): unknown;
  nav?(): unknown;
}>();

const section = computed(() => sectionDefinition(props.page));

const bodyEl = useTemplateRef<HTMLElement>('bodyEl');
const { scrolled: bodyScrolled, onScroll } = useScrolledShadow(bodyEl);

const headerScrolled = computed(() => (props.body === 'fill' ? Boolean(props.scrolled) : bodyScrolled.value));

const forwardedHeaderSlots = computed(() =>
  HEADER_SLOT_NAMES.filter((name) => Boolean(slots[name as HeaderSlotName])),
);

const bodyClass = computed(() => {
  if (props.body === 'fill') {
    return 'relative min-h-0 flex-1';
  }

  return 'min-h-0 flex-1 overflow-auto';
});

function onBodyScroll(event: Event): void {
  if (props.body === 'scroll') {
    onScroll(event);
  }
}

function scrollToTop(): void {
  if (props.body !== 'scroll' || !bodyEl.value) {
    return;
  }

  bodyEl.value.scrollTo({ top: 0 });
  bodyScrolled.value = false;
}

defineExpose({ scrollToTop });
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <AppPageHeader
      :title="section.label"
      :icon="section.icon"
      :subtitle="subtitle"
      :help="help"
      :badge="badge"
      :scrolled="headerScrolled"
    >
      <template
        v-for="slotName in forwardedHeaderSlots"
        :key="slotName"
        #[slotName]="slotProps"
      >
        <slot :name="slotName" v-bind="slotProps ?? {}" />
      </template>
    </AppPageHeader>

    <div
      ref="bodyEl"
      :class="bodyClass"
      @scroll.passive="onBodyScroll"
    >
      <slot />
    </div>
  </div>
</template>