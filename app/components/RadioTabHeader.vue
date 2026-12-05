<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { useElementSize } from '@vueuse/core';
import { headerShadowClass } from '~/utils/header-ui';
import {
  healRadioTabModel,
  radioSubTabsProps,
  radioSubTabsUi,
  radioTabHeaderBandClass,
  type RadioTabHeaderBadge,
} from '~/utils/radio-tab-header';

const props = defineProps<{
  status?: string;
  statusIcon?: string;
  help?: string | { menu?: string; text?: string; constraint?: string };
  badge?: RadioTabHeaderBadge;
  tabs?: TabsItem[];
  scrolled?: boolean;
}>();

const tab = defineModel<string>('tab');

const root = useTemplateRef<HTMLElement>('root');
const { width } = useElementSize(root);

const compactActions = computed(() => width.value > 0 && width.value < 512);
const compactBadge = computed(() => width.value > 0 && width.value < 352);

const showSubTabs = computed(() => (props.tabs?.length ?? 0) >= 2);

const statusEl = useTemplateRef<HTMLElement>('statusEl');
const statusTruncated = ref(false);

function refreshStatusTruncation(): void {
  const element = statusEl.value;

  if (!element || !props.status) {
    statusTruncated.value = false;
    return;
  }

  statusTruncated.value = element.scrollWidth > element.clientWidth;
}

watch(() => props.status, () => nextTick(refreshStatusTruncation), { immediate: true });
watch(width, () => refreshStatusTruncation());

function healActiveTab(): void {
  const healed = healRadioTabModel(tab.value, props.tabs);

  if (healed !== undefined && healed !== tab.value) {
    tab.value = healed;
  }
}

watch(() => props.tabs, healActiveTab, { immediate: true, deep: true });
watch(tab, healActiveTab);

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
  <div
    ref="root"
    :class="[radioTabHeaderBandClass, scrolled ? headerShadowClass : '']"
  >
    <div class="flex items-center gap-2 py-2">
      <div class="min-w-0 flex-1">
        <div class="flex min-h-12 min-w-0 items-center gap-1.5">
          <slot name="status">
            <UIcon v-if="statusIcon" :name="statusIcon" class="size-4 shrink-0 text-muted" />
            <UTooltip :text="status ?? ''" :disabled="!statusTruncated">
              <p
                ref="statusEl"
                class="min-w-0 truncate text-sm font-medium text-highlighted"
                aria-live="polite"
              >
                {{ status }}
              </p>
            </UTooltip>
          </slot>
          <HelpTooltip v-if="help" v-bind="typeof help === 'string' ? { text: help } : help" />
        </div>

        <div v-if="showSubTabs" class="overflow-x-auto pb-2.5">
          <UTabs v-model="tab" v-bind="radioSubTabsProps" :items="tabs" :ui="radioSubTabsUi" />
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2 self-center">
        <slot name="badge" :compact="compactBadge">
          <span v-if="badge" class="inline-flex items-center">
            <span class="sr-only" aria-live="polite">{{ badge.label }}</span>
            <UTooltip :text="badgeTooltipText" :disabled="badgeTooltipDisabled">
              <UBadge
                :label="compactBadge ? undefined : badge.label"
                :color="badge.color"
                variant="subtle"
                size="sm"
                :icon="badge.icon"
                :aria-label="badgeAriaLabel"
              />
            </UTooltip>
          </span>
        </slot>
        <slot name="actions" :compact="compactActions" />
      </div>
    </div>
  </div>
</template>
