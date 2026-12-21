<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { ALL_CHANNELS_TAB_ID, type ChannelGroup } from '~/utils/channel-groups';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';

const props = withDefaults(
  defineProps<{
    groups: ChannelGroup[];
    appearance?: 'inline' | 'toolbar';
    counts?: Record<string, number>;
  }>(),
  { appearance: 'inline' },
);

const activeId = defineModel<string>('activeId', { required: true });

function tabLabel(value: string, base: string): string {
  const count = props.counts?.[value];

  return count === undefined ? base : `${base} ${count}`;
}

const items = computed<TabsItem[]>(() => [
  {
    label: tabLabel(ALL_CHANNELS_TAB_ID, 'All'),
    value: ALL_CHANNELS_TAB_ID,
    icon: 'i-lucide-library',
  },
  ...props.groups.map((group) => ({
    label: tabLabel(group.id, group.name),
    value: group.id,
    icon: group.icon ?? 'i-lucide-folder',
  })),
]);
</script>

<template>
  <div :class="appearance === 'toolbar' ? 'min-w-0 flex-1' : 'flex min-w-0 items-center gap-1.5'">
    <UTabs
      v-model="activeId"
      :items="items"
      :content="false"
      class="min-w-0"
      v-bind="
        appearance === 'toolbar'
          ? pageNavPillsProps
          : { color: 'primary', variant: 'link', size: 'sm' }
      "
      :ui="
        appearance === 'toolbar'
          ? pageNavPillsUi
          : {
              list: 'overflow-x-auto',
              trigger: 'shrink-0 data-[state=inactive]:text-muted data-[state=active]:text-primary',
              leadingIcon: 'text-current',
              indicator: 'bg-primary bottom-0 h-0.5 rounded-full',
            }
      "
    />
  </div>
</template>
