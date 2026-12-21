<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui';
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuRoot,
  ContextMenuSeparator,
  ContextMenuTrigger,
  TabsList,
  TabsRoot,
  TabsTrigger,
} from 'reka-ui';
import { ALL_CHANNELS_TAB_ID, type ChannelGroup } from '~/utils/channel-groups';
import { channelGroupTabMenuItems } from '~/utils/channel-group-tab-menu';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';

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

const contextMenuOpenById = reactive<Record<string, boolean>>({});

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

function onEditableTabKeydown(event: KeyboardEvent, group: ChannelGroup): void {
  if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    event.preventDefault();
    event.stopPropagation();
    contextMenuOpenById[group.id] = true;
  }
}

const inlineItems = computed(() => [
  {
    label: tabCount(ALL_CHANNELS_TAB_ID) === undefined ? 'All' : `All ${tabCount(ALL_CHANNELS_TAB_ID)}`,
    value: ALL_CHANNELS_TAB_ID,
    icon: 'i-lucide-library',
  },
  ...props.groups.map((group) => ({
    label:
      tabCount(group.id) === undefined ? group.name : `${group.name} ${tabCount(group.id)}`,
    value: group.id,
    icon: group.icon ?? 'i-lucide-folder',
  })),
]);

const toolbarTriggerClass = `${pageNavPillsUi.trigger} v4-channel-group-tab-trigger inline-flex items-center gap-1.5`;
const toolbarListClass = `${pageNavPillsUi.list} v4-channel-group-tabs-list`;
const toolbarLeadingIconClass = `${pageNavPillsUi.leadingIcon} v4-channel-group-tab-icon`;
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

    <TabsRoot
      v-else
      v-model="activeId"
      v-bind="pageNavPillsProps"
      :class="['min-w-0', pageNavPillsUi.root]"
      data-test="channel-group-tabs-toolbar"
    >
      <TabsList :class="['min-w-0', toolbarListClass]">
        <div
          class="v4-channel-group-tab-wrap inline-flex shrink-0 items-center"
          :class="{ 'v4-channel-group-tab-wrap--active': activeId === ALL_CHANNELS_TAB_ID }"
        >
          <TabsTrigger
            :value="ALL_CHANNELS_TAB_ID"
            :class="toolbarTriggerClass"
            data-test="channel-group-tab-all"
          >
            <UIcon name="i-lucide-library" :class="toolbarLeadingIconClass" />
            <span class="v4-channel-group-tab-label truncate">All</span>
            <span v-if="tabCount(ALL_CHANNELS_TAB_ID) !== undefined" class="v4-channel-group-tab-count">
              {{ tabCount(ALL_CHANNELS_TAB_ID) }}
            </span>
          </TabsTrigger>
        </div>

        <div
          v-for="group in groups"
          :key="group.id"
          class="v4-channel-group-tab-wrap inline-flex shrink-0 items-center gap-0.5"
          :class="{ 'v4-channel-group-tab-wrap--active': activeId === group.id }"
          :data-test="`channel-group-tab-wrap-${group.id}`"
        >
          <template v-if="groupIsEditable(group)">
            <div class="inline-flex items-center gap-0.5">
              <ContextMenuRoot v-model:open="contextMenuOpenById[group.id]">
                <ContextMenuTrigger as-child>
                  <TabsTrigger
                    :value="group.id"
                    :class="toolbarTriggerClass"
                    :data-test="`channel-group-tab-${group.id}`"
                    @keydown="onEditableTabKeydown($event, group)"
                  >
                    <UIcon :name="group.icon ?? 'i-lucide-folder'" :class="toolbarLeadingIconClass" />
                    <span class="v4-channel-group-tab-label truncate">{{ group.name }}</span>
                    <span v-if="tabCount(group.id) !== undefined" class="v4-channel-group-tab-count">
                      {{ tabCount(group.id) }}
                    </span>
                  </TabsTrigger>
                </ContextMenuTrigger>
                <ContextMenuPortal>
                  <ContextMenuContent
                    class="z-50 min-w-44 rounded-md border border-default bg-elevated p-1 shadow-lg"
                    :data-test="`channel-group-tab-context-${group.id}`"
                  >
                    <ContextMenuItem
                      class="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-highlighted outline-none data-[highlighted]:bg-elevated"
                      @select="emit('rename-group', group)"
                    >
                      <UIcon name="i-lucide-pencil" class="size-4 shrink-0" />
                      Rename group…
                    </ContextMenuItem>
                    <ContextMenuSeparator class="-mx-1 my-1 h-px bg-default" />
                    <ContextMenuItem
                      class="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-error outline-none data-[highlighted]:bg-elevated"
                      @select="emit('delete-group', group)"
                    >
                      <UIcon name="i-lucide-trash-2" class="size-4 shrink-0" />
                      Delete group
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenuPortal>
              </ContextMenuRoot>

              <UDropdownMenu
                v-if="activeId === group.id"
                :items="menuItemsForGroup(group)"
                :content="{ align: 'start' }"
              >
                <button
                  type="button"
                  class="v4-channel-group-tab-menu-button inline-flex size-7 shrink-0 items-center justify-center rounded-md"
                  aria-haspopup="menu"
                  :aria-label="`${group.name} group actions`"
                  :data-test="`channel-group-tab-menu-${group.id}`"
                  @click.stop
                >
                  <UIcon name="i-lucide-ellipsis" class="size-4" />
                </button>
              </UDropdownMenu>
            </div>
          </template>

          <TabsTrigger
            v-else
            :value="group.id"
            :class="toolbarTriggerClass"
            :data-test="`channel-group-tab-${group.id}`"
          >
            <UIcon :name="group.icon ?? 'i-lucide-folder'" :class="toolbarLeadingIconClass" />
            <span class="v4-channel-group-tab-label truncate">{{ group.name }}</span>
            <span v-if="tabCount(group.id) !== undefined" class="v4-channel-group-tab-count">
              {{ tabCount(group.id) }}
            </span>
          </TabsTrigger>
        </div>
      </TabsList>
    </TabsRoot>
  </div>
</template>