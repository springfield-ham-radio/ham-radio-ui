<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import {
  headerShadowClass,
  pageHeaderBandClass,
  type HeaderBadge,
} from '~/utils/header-ui';

const props = defineProps<{
  title: string;
  icon?: string;
  subtitle?: string;
  help?: string | { menu?: string; text?: string; constraint?: string };
  badge?: HeaderBadge;
  scrolled?: boolean;
}>();

const slots = defineSlots<{
  subtitle?: () => unknown;
  help?: () => unknown;
  badge?: (props: { compact: boolean }) => unknown;
  secondary?: (props: { compact: boolean }) => unknown;
  primary?: (props: { compact: boolean }) => unknown;
  nav?: () => unknown;
}>();

const root = useTemplateRef<HTMLElement>('root');
const { width } = useElementSize(root);

const compactSecondary = computed(() => width.value > 0 && width.value < 512);
const compactPrimary = computed(() => width.value > 0 && width.value < 352);
const compactBadge = computed(() => width.value > 0 && width.value < 512);

const showNav = computed(() => Boolean(slots.nav));

const showSubtitleLine = computed(() => Boolean(props.subtitle || slots.subtitle));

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

  if (compactBadge.value) {
    return source.label;
  }

  return '';
});

const badgeTooltipDisabled = computed(() => badgeTooltipText.value.length === 0);
</script>

<template>
  <header
    ref="root"
    :class="[pageHeaderBandClass, scrolled ? headerShadowClass : '']"
  >
    <div class="relative flex gap-3 px-4">
      <div class="min-w-0 flex-1 pb-3 pt-3">
        <div
          class="flex min-w-0 gap-3"
          :class="showSubtitleLine ? 'items-start' : 'min-h-[72px] items-center'"
        >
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
              <slot name="badge" :compact="compactBadge">
                <span v-if="badge" class="inline-flex items-center">
                  <span class="sr-only" aria-live="polite">{{ badge.label }}</span>
                  <UTooltip :text="badgeTooltipText" :disabled="badgeTooltipDisabled">
                    <UBadge
                      :label="compactBadge ? undefined : badge.label"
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
              v-if="showSubtitleLine"
              class="mt-0.5 min-w-0 @max-[40rem]:max-w-full"
            >
              <slot name="subtitle">
                <UTooltip :text="subtitle ?? ''" :disabled="!subtitleTruncated">
                  <p
                    ref="subtitleEl"
                    class="truncate text-sm text-muted @max-[40rem]:truncate"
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
          v-if="showNav"
          class="mt-1 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <slot name="nav" />
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2 self-center pb-3 pt-3">
        <slot name="secondary" :compact="compactSecondary" />
        <slot name="primary" :compact="compactPrimary" />
      </div>
    </div>

    <div
      class="pointer-events-none absolute bottom-0 left-4 h-0.5 w-[168px] bg-gradient-to-r from-primary via-primary/70 to-transparent"
      aria-hidden="true"
    />
  </header>
</template>