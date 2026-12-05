<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import {
  headerShadowClass,
  pageHeaderBandClass,
  type HeaderBadge,
} from '~/utils/header-ui';
import {
  CONNECTION_BADGE_COMPACT_BELOW_PX,
  HEADER_ACTION_COMPACT_BELOW_PX,
  type ConnectionStatus,
} from '~/utils/connection-status';

const props = defineProps<{
  title: string;
  icon?: string;
  subtitle?: string;
  help?: string | { menu?: string; text?: string; constraint?: string };
  badge?: HeaderBadge;
  connection?: ConnectionStatus;
  scrolled?: boolean;
}>();

watchEffect(() => {
  if (import.meta.dev && props.badge && props.connection) {
    console.warn('AppPageHeader: pass connection or badge, not both. connection wins.');
  }
});

const root = useTemplateRef<HTMLElement>('root');
const { width } = useElementSize(root);

const compactPrimaryAction = computed(() => width.value > 0 && width.value < CONNECTION_BADGE_COMPACT_BELOW_PX);
const compactSecondaryAction = computed(
  () => width.value > 0 && width.value < HEADER_ACTION_COMPACT_BELOW_PX,
);
const compactConnectionBadge = computed(() => width.value > 0 && width.value < CONNECTION_BADGE_COMPACT_BELOW_PX);

const badgeAriaLabel = computed(() => {
  const source = props.badge;

  if (!source) {
    return undefined;
  }

  return source.tooltip ? `${source.label}. ${source.tooltip}` : source.label;
});

const badgeTooltipText = computed(() => {
  const source = props.badge;

  if (!source) {
    return '';
  }

  if (source.tooltip) {
    return source.tooltip;
  }

  if (compactConnectionBadge.value) {
    return source.label;
  }

  return '';
});

const badgeTooltipDisabled = computed(() => badgeTooltipText.value.length === 0);

const subtitleEl = useTemplateRef<HTMLElement>('subtitleEl');
const subtitleTruncated = ref(false);

function refreshSubtitleTruncation(): void {
  const element = subtitleEl.value;

  if (!element || !props.subtitle) {
    subtitleTruncated.value = false;
    return;
  }

  subtitleTruncated.value = element.scrollWidth > element.clientWidth;
}

watch(() => props.subtitle, () => nextTick(refreshSubtitleTruncation), { immediate: true });
watch(width, () => refreshSubtitleTruncation());
</script>

<template>
  <header
    ref="root"
    :class="[pageHeaderBandClass, scrolled ? headerShadowClass : '']"
  >
    <div class="relative z-10 flex gap-3 px-4">
      <div class="min-w-0 flex-1">
        <div class="flex min-h-[72px] min-w-0 items-center gap-3 py-2.5">
          <div
            v-if="icon"
            class="flex size-[42px] shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/25"
          >
            <UIcon :name="icon" class="size-5" />
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex min-w-0 items-center gap-1.5">
              <h2 class="truncate text-xl font-semibold tracking-tight text-highlighted">
                {{ title }}
              </h2>
              <slot name="help">
                <HelpTooltip v-if="help" v-bind="typeof help === 'string' ? { text: help } : help" />
              </slot>
              <slot name="badge" :compact="compactConnectionBadge">
                <ConnectionStatusBadge
                  v-if="connection"
                  :status="connection"
                  :variant="compactConnectionBadge ? 'compact' : 'default'"
                  size="md"
                />
                <span v-else-if="badge" class="inline-flex items-center">
                  <UTooltip :text="badgeTooltipText" :disabled="badgeTooltipDisabled">
                    <UBadge
                      :label="compactConnectionBadge ? undefined : badge.label"
                      :color="badge.color"
                      variant="subtle"
                      size="md"
                      :icon="badge.icon"
                      :aria-label="badgeAriaLabel"
                    />
                  </UTooltip>
                </span>
              </slot>
            </div>

            <div
              v-if="subtitle || $slots.subtitle"
              class="mt-0.5 min-w-0"
            >
              <slot name="subtitle">
                <UTooltip :text="subtitle ?? ''" :disabled="!subtitleTruncated">
                  <p
                    ref="subtitleEl"
                    class="truncate text-sm text-muted"
                    aria-live="polite"
                  >
                    {{ subtitle }}
                  </p>
                </UTooltip>
              </slot>
            </div>
          </div>
        </div>

        <div
          v-if="$slots.nav"
          data-test="page-nav-row"
          class="mt-1 overflow-x-auto pb-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <slot name="nav" />
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2 self-center py-2.5">
        <slot name="secondary" :compact="compactSecondaryAction" />
        <slot name="primary" :compact="compactPrimaryAction" />
      </div>
    </div>
  </header>
</template>
