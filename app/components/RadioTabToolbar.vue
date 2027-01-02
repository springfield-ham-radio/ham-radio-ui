<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { useElementSize } from '@vueuse/core';
import { headerShadowClass } from '~/utils/header-ui';
import {
  healRadioTabModel,
  radioSubTabsProps,
  radioSubTabsUi,
} from '~/utils/radio-tab-header';

const props = defineProps<{
  status?: string;
  statusIcon?: string;
  help?: string | { menu?: string; text?: string; constraint?: string };
  tabs?: TabsItem[];
  scrolled?: boolean;
  /** Hide the default status/help cluster (APRS uses KISS popover instead). */
  hideStatusCluster?: boolean;
}>();

const tab = defineModel<string>('tab');
const slots = useSlots();

const showSubTabs = computed(() => (props.tabs?.length ?? 0) >= 2);
const hasStatusCluster = computed(
  () => !props.hideStatusCluster && (Boolean(props.status) || Boolean(props.help) || Boolean(slots.status)),
);
const showToolbar = computed(() => showSubTabs.value || hasStatusCluster.value || Boolean(slots['after-tabs']));

const root = useTemplateRef<HTMLElement>('root');
const { width } = useElementSize(root);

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
</script>

<template>
  <ContentToolbar
    v-if="showToolbar"
    ref="root"
    variant="radio-subbar"
    :class="scrolled ? headerShadowClass : ''"
  >
    <div class="flex min-w-0 items-center gap-2">
      <div v-if="showSubTabs" class="min-w-0 overflow-x-auto">
        <UTabs v-model="tab" v-bind="radioSubTabsProps" :items="tabs" :ui="radioSubTabsUi" />
      </div>
      <slot name="after-tabs" />
    </div>

    <template #identity>
      <slot name="identity" />
    </template>

    <template #end>
      <div
        v-if="hasStatusCluster"
        class="flex min-w-0 shrink items-center gap-1.5 self-center"
      >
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
    </template>
  </ContentToolbar>
</template>