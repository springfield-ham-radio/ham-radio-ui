<script setup lang="ts">
import type { DropdownMenuItem, TabsItem } from '@nuxt/ui';
import { ALL_CHANNELS_TAB_ID, type ChannelGroup } from '~/utils/channel-groups';
import { channelGroupTabMenuItems } from '~/utils/channel-group-tab-menu';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';

type ChannelGroupTabItem = TabsItem & {
  value: string;
  group?: ChannelGroup;
  editable?: boolean;
};

const props = withDefaults(
  defineProps<{
    groups: ChannelGroup[];
    appearance?: 'inline' | 'toolbar';
    counts?: Record<string, number>;
    canEditGroup?: (group: ChannelGroup) => boolean;
  }>(),
  { appearance: 'inline' },
);

const emit = defineEmits<{
  'rename-group': [group: ChannelGroup];
  'delete-group': [group: ChannelGroup];
}>();

const activeId = defineModel<string>('activeId', { required: true });

const useToolbarGroupActions = computed(() => props.appearance === 'toolbar' && props.canEditGroup !== undefined);

const contextMenuOpen = shallowRef(false);
const contextMenuGroup = shallowRef<ChannelGroup | undefined>();

function tabCount(value: string): number | undefined {
  return props.counts?.[value];
}

function groupIsEditable(group: ChannelGroup): boolean {
  if (group.builtin) {
    return false;
  }

  return props.canEditGroup?.(group) ?? false;
}

function menuItemsForGroup(group: ChannelGroup): DropdownMenuItem[][] {
  return channelGroupTabMenuItems({
    onRename() {
      emit('rename-group', group);
    },
    onDelete() {
      emit('delete-group', group);
    },
  });
}

const contextMenuDropdownItems = computed(() => {
  if (!contextMenuGroup.value) {
    return [];
  }

  return menuItemsForGroup(contextMenuGroup.value);
});

function groupFromTabPointer(event: Event): ChannelGroup | undefined {
  const trigger = (event.target as HTMLElement | null)?.closest('[data-slot="trigger"]');

  if (!trigger) {
    return undefined;
  }

  const root = trigger.closest('[data-slot="root"]');

  if (!root) {
    return undefined;
  }

  const triggers = [...root.querySelectorAll('[data-slot="trigger"]')];
  const index = triggers.indexOf(trigger);

  if (index < 0) {
    return undefined;
  }

  const item = toolbarTabItems.value[index];

  if (!item?.editable || !item.group) {
    return undefined;
  }

  return item.group;
}

function onTabContextMenu(event: MouseEvent): void {
  const group = groupFromTabPointer(event);

  if (!group) {
    return;
  }

  contextMenuGroup.value = group;
}

function onTabsKeydownCapture(event: KeyboardEvent): void {
  if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) {
    return;
  }

  const group = groupFromTabPointer(event);

  if (!group) {
    return;
  }

  event.preventDefault();
  contextMenuGroup.value = group;
  contextMenuOpen.value = true;
}

function tabDisplayName(item: ChannelGroupTabItem): string {
  if (item.value === ALL_CHANNELS_TAB_ID) {
    return 'All';
  }

  return item.group?.name ?? String(item.label ?? '');
}

const inlineItems = computed(() => [
  {
    label: tabCount(ALL_CHANNELS_TAB_ID) === undefined ? 'All' : `All ${tabCount(ALL_CHANNELS_TAB_ID)}`,
    value: ALL_CHANNELS_TAB_ID,
    icon: 'i-lucide-library',
  },
  ...props.groups.map((group) => ({
    label: tabCount(group.id) === undefined ? group.name : `${group.name} ${tabCount(group.id)}`,
    value: group.id,
    icon: group.icon ?? 'i-lucide-folder',
  })),
]);

const toolbarTabItems = computed<ChannelGroupTabItem[]>(() => [
  {
    label: 'All',
    value: ALL_CHANNELS_TAB_ID,
    icon: 'i-lucide-library',
    editable: false,
  },
  ...props.groups.map((group) => ({
    label: group.name,
    value: group.id,
    icon: group.icon ?? 'i-lucide-folder',
    group,
    editable: groupIsEditable(group),
  })),
]);

const toolbarTabsUi = {
  ...pageNavPillsUi,
  list: `${pageNavPillsUi.list} v4-channel-group-tabs-list`,
  trigger: `${pageNavPillsUi.trigger} v4-channel-group-tab-trigger gap-1.5`,
  leadingIcon: `${pageNavPillsUi.leadingIcon} v4-channel-group-tab-icon`,
  indicator: 'v4-channel-group-tab-indicator bg-transparent ring-1 shadow-none rounded-md',
};

function openMenuFromTrailingKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Enter' && event.key !== ' ') {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  (event.currentTarget as HTMLElement).click();
}
</script>

<template>
  <div :class="appearance === 'toolbar' ? 'min-w-0 flex-1' : 'flex min-w-0 items-center gap-1.5'">
    <UTabs
      v-if="!useToolbarGroupActions"
      v-model="activeId"
      :items="inlineItems"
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

    <UContextMenu
      v-else
      v-model:open="contextMenuOpen"
      :items="contextMenuDropdownItems"
      :disabled="contextMenuDropdownItems.length === 0"
    >
      <div class="min-w-0" @keydown.capture="onTabsKeydownCapture">
        <UTabs
          v-model="activeId"
          :items="toolbarTabItems"
          :content="false"
          class="min-w-0"
          data-test="channel-group-tabs-toolbar"
          v-bind="pageNavPillsProps"
          :ui="toolbarTabsUi"
          @contextmenu.capture="onTabContextMenu"
        >
          <template #default="{ item }">
            <span class="v4-channel-group-tab-label truncate">{{ tabDisplayName(item as ChannelGroupTabItem) }}</span>
            <span
              v-if="tabCount((item as ChannelGroupTabItem).value) !== undefined"
              class="v4-channel-group-tab-count"
            >
              {{ tabCount((item as ChannelGroupTabItem).value) }}
            </span>
          </template>

          <template #trailing="{ item }">
            <UDropdownMenu
              v-if="(item as ChannelGroupTabItem).editable && activeId === (item as ChannelGroupTabItem).value"
              class="v4-channel-group-tab-menu"
              :items="menuItemsForGroup((item as ChannelGroupTabItem).group!)"
              :content="{ align: 'start' }"
            >
              <span
                role="button"
                tabindex="0"
                class="v4-channel-group-tab-menu-button -mr-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md"
                aria-haspopup="menu"
                :aria-label="`${(item as ChannelGroupTabItem).group!.name} group actions`"
                :data-test="`channel-group-tab-menu-${(item as ChannelGroupTabItem).value}`"
                @click.stop
                @keydown="openMenuFromTrailingKeydown"
              >
                <UIcon name="i-lucide-ellipsis" class="size-3.5" />
              </span>
            </UDropdownMenu>
          </template>
        </UTabs>
      </div>
    </UContextMenu>
  </div>
</template>