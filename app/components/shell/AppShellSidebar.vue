<script setup lang="ts">
import {
  APP_SHELL_DEVELOPER_GROUP,
  APP_SHELL_OPERATE_GROUP,
  APP_SHELL_TOOLS_GROUP,
  sectionDefinition,
  sectionForPath,
  sectionShortcutLabel,
  type AppSectionId,
} from '~/utils/app-sections';
import { APP_NAME } from '~/utils/app-name';
import { headerVersionBadgeTooltip } from '~/utils/app-version-label';
import { APP_COMMIT, APP_VERSION, IS_RELEASE_BUILD } from '~/utils/app-version';
import { runtimePlatform } from '~/utils/runtime-platform';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import {
  buildCardConnectionStatus,
  useCardConnectionLookup,
} from '~/composables/useCardConnectionLookup';
import { openRadioPopoutWindow } from '~/utils/radio-popout-window';
import { savedRadioModelLabel } from '~/utils/saved-radios';
import { sidebarOpenRadioShortcutHint } from '~/utils/keyboard-shortcuts-reference';
import { canHideCard } from '~/utils/radio-board-visibility';
import { isPaneReorderDrag } from '~/utils/radio-board-pane-drag';
import type { RadioBoardDragState } from '~/utils/radio-board-pane-drag';
import { usePaneReorderDragController } from '~/composables/usePaneReorderDragController';
import { SIDEBAR_RADIO_ID_ATTR } from '~/utils/radio-board-pane-reorder';

const router = useRouter();
const route = useRoute();
const { collapsed, toggle } = useShellSidebar();
const { show: showCommandPalette } = useCommandPalette();
const { panels: developerPanels } = useDeveloperPanels();
const { capturing: snifferCapturing } = useSnifferLocalCaptureState();
const {
  cards,
  hiddenIds,
  soloRestoreIds,
  selectCardFromSidebar,
  toggleCardVisibility,
  soloCard,
  focusedCardId,
  isVisible,
  reorderCards,
  moveCardInSidebarOrder,
} = useRadioBoard();
const boardDrag = useState<RadioBoardDragState>('radio-board-drag', () => undefined);
const { startPaneReorder } = usePaneReorderDragController({
  boardDrag,
  onReorder: (draggedId, targetId, placeAfter) => reorderCards(draggedId, targetId, placeAfter),
  resolveCardOrder: () => cards.value.map((card) => card.id),
});
const sidebarDraggingCardId = computed(() =>
  isPaneReorderDrag(boardDrag.value) && boardDrag.value.targetAttribute === SIDEBAR_RADIO_ID_ATTR
    ? boardDrag.value.cardId
    : undefined,
);
const { radios } = useSavedRadios();
const { configurations, cardMemoryUnsavedCount } = useRadio();
const cardConnectionLookup = useCardConnectionLookup();

const macUi = computed(() => runtimePlatform() === 'macos' || (!isTauriRuntime() && navigator.platform.includes('Mac')));
const shortcutPrefs = computed(() => (macUi.value ? '⌘,' : 'Ctrl+,'));

const activeSection = computed(() => sectionForPath(route.path));

const versionBadgeLabel = computed(() =>
  IS_RELEASE_BUILD ? `v${APP_VERSION}` : `Local · ${APP_VERSION}`,
);
const versionBadgeTooltip = computed(() =>
  IS_RELEASE_BUILD ? "What's new" : headerVersionBadgeTooltip(APP_VERSION, APP_COMMIT),
);

const groups = computed(() => {
  const list = [APP_SHELL_OPERATE_GROUP, APP_SHELL_TOOLS_GROUP];

  if (developerPanels.value.driverDevelopment || developerPanels.value.snifferTab) {
    list.push(APP_SHELL_DEVELOPER_GROUP);
  }

  return list;
});

const openRadiosForSidebar = computed(() => {
  return cards.value.flatMap((card, cardIndex) => {
    let name = '';
    let model = '';

    if (card.guest) {
      name = card.guest.name;
      model = card.guest.model;
    } else if (card.savedRadioId) {
      const radio = radios.value.find((entry) => entry.id === card.savedRadioId);

      if (!radio) {
        return [];
      }

      name = radio.name;
      model = savedRadioModelLabel(radio, configurations.value);
    } else {
      return [];
    }

    const connection = buildCardConnectionStatus(card.id, cardConnectionLookup.value);
    const unsavedCount = cardMemoryUnsavedCount(card.id);
    const visible = isVisible(card.id);
    const focused = focusedCardId.value === card.id;
    const sidebarIndex = cardIndex + 1;
    let rowState: 'focused' | 'visible' | 'hidden' = 'visible';

    if (!visible) {
      rowState = 'hidden';
    } else if (focused && route.path === '/') {
      rowState = 'focused';
    }

    return [
      {
        id: card.id,
        name,
        model,
        live: connection.state === 'connected',
        unsavedCount,
        shortcutHint: sidebarOpenRadioShortcutHint(sidebarIndex, macUi.value),
        rowState,
        hiddenOnSidebar: !visible,
        canHide: canHideCard(card.id, cards.value.map((entry) => entry.id), hiddenIds.value),
        soloRestoreActive: soloRestoreIds.value !== null,
      },
    ];
  });
});

const soloRestoreActive = computed(() => soloRestoreIds.value !== null);

function navigateSection(sectionId: AppSectionId): void {
  void router.push(sectionDefinition(sectionId).path);
}

function onRadioRowClick(cardId: string): void {
  if (route.path !== '/') {
    void router.push('/');
  }

  selectCardFromSidebar(cardId);
}

function onEyeClick(cardId: string, event: MouseEvent): void {
  if (event.altKey) {
    soloCard(cardId);
    return;
  }

  toggleCardVisibility(cardId);
}

function onSidebarRadioKeydown(cardId: string, event: KeyboardEvent): void {
  if (!event.altKey || event.metaKey || event.ctrlKey) {
    return;
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault();
    moveCardInSidebarOrder(cardId, 'up');
    return;
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    moveCardInSidebarOrder(cardId, 'down');
  }
}

async function popoutRadio(cardId: string, title: string): Promise<void> {
  await openRadioPopoutWindow(cardId, title);
}

function sectionRowClass(sectionId: AppSectionId): string {
  return activeSection.value === sectionId && route.path === sectionDefinition(sectionId).path
    ? 'v4-sidebar-nav-active'
    : 'text-highlighted hover:bg-default/60';
}

function showSection(sectionId: AppSectionId): boolean {
  if (sectionId === 'driver') {
    return developerPanels.value.driverDevelopment;
  }

  if (sectionId === 'sniffer') {
    return developerPanels.value.snifferTab;
  }

  return true;
}
</script>

<template>
  <aside
    v-show="!collapsed"
    class="v4-sidebar flex h-full shrink-0 flex-col border-r"
    aria-label="Main"
    data-test="app-shell-sidebar"
  >
    <div
      class="v4-sidebar-titlebar-row flex h-[52px] shrink-0 items-center justify-between px-3"
      data-tauri-drag-region
    >
      <div class="min-w-0 flex-1" data-tauri-drag-region />
      <UButton
        class="v4-focus-ring v4-no-drag"
        icon="i-lucide-panel-left"
        color="neutral"
        variant="ghost"
        size="md"
        aria-label="Toggle sidebar"
        @click="toggle"
      />
    </div>

    <div class="px-3 pb-2">
      <button
        type="button"
        class="v4-focus-ring flex h-[34px] w-full items-center justify-between rounded-lg border px-2.5 text-xs font-medium text-muted"
        style="border-color: var(--v4-control-border); background: var(--v4-main-bg)"
        @click="showCommandPalette"
      >
        <span class="inline-flex items-center gap-2">
          <UIcon name="i-lucide-search" class="size-3.5" />
          Jump to…
        </span>
        <span class="rounded border px-1 text-[11px] font-semibold" style="border-color: var(--v4-control-border)">
          {{ macUi ? '⌘K' : 'Ctrl+K' }}
        </span>
      </button>
    </div>

    <nav class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pb-2">
      <div v-for="group in groups" :key="group.id">
        <p class="px-2 pb-1 text-[11px] font-bold uppercase tracking-wide text-muted">{{ group.label }}</p>
        <ul class="flex flex-col gap-0.5">
          <li v-for="sectionId in group.sectionIds" :key="sectionId">
            <template v-if="showSection(sectionId)">
              <button
                type="button"
                class="v4-focus-ring flex h-[34px] w-full items-center justify-between rounded-lg px-2 text-[13px] font-medium"
                :class="sectionRowClass(sectionId)"
                @click="navigateSection(sectionId)"
              >
                <span class="inline-flex items-center gap-2">
                  <UIcon :name="sectionDefinition(sectionId).icon" class="size-4 text-muted" />
                  {{ sectionDefinition(sectionId).label }}
                  <span
                    v-if="sectionId === 'sniffer' && snifferCapturing"
                    class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                    :class="'v4-status-warning'"
                  >
                    <UIcon name="i-lucide-square" class="size-2.5" />
                    REC
                  </span>
                </span>
                <span v-if="sectionShortcutLabel(sectionId, macUi)" class="text-[11px] text-muted">
                  {{ sectionShortcutLabel(sectionId, macUi) }}
                </span>
              </button>

              <ul
                v-if="sectionId === 'radio' && openRadiosForSidebar.length > 0"
                class="ms-4 mt-0.5 flex flex-col gap-0.5"
                aria-label="Open radios"
              >
                <li v-for="radio in openRadiosForSidebar" :key="radio.id">
                  <div
                    class="v4-sidebar-open-radio-item group flex min-w-0 items-stretch"
                    :class="{
                      'v4-sidebar-open-radio-row-dragging': sidebarDraggingCardId === radio.id,
                    }"
                    :data-sidebar-radio-id="radio.id"
                  >
                    <button
                      type="button"
                      draggable="false"
                      class="v4-sidebar-radio-grip v4-no-drag v4-focus-ring shrink-0 rounded text-muted"
                      aria-label="Reorder radio"
                      @pointerdown="startPaneReorder(radio.id, SIDEBAR_RADIO_ID_ATTR, $event)"
                    >
                      <UIcon name="i-lucide-grip-vertical" class="size-3.5" />
                    </button>
                    <div class="v4-sidebar-open-radio-branch flex min-w-0 flex-1 items-stretch ps-2">
                      <div
                        class="v4-sidebar-open-radio-row flex min-w-0 min-h-10 flex-1 items-stretch gap-1 rounded-lg"
                        :class="{
                          'v4-sidebar-radio-row-focused': radio.rowState === 'focused',
                          'v4-sidebar-radio-row-visible': radio.rowState === 'visible',
                          'v4-sidebar-radio-row-hidden': radio.rowState === 'hidden',
                        }"
                      >
                      <button
                        type="button"
                        class="v4-focus-ring v4-sidebar-open-radio-main min-w-0 flex-1 text-left"
                        :aria-current="radio.rowState === 'focused' ? 'true' : undefined"
                        @click="onRadioRowClick(radio.id)"
                        @keydown="onSidebarRadioKeydown(radio.id, $event)"
                      >
                        <span class="block min-w-0">
                          <span class="flex min-w-0 items-center gap-1">
                            <span class="min-w-0 truncate text-[13px] font-medium">{{ radio.name }}</span>
                            <span
                              v-if="radio.unsavedCount > 0"
                              class="v4-sidebar-open-radio-unsaved v4-status-warning inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-px text-[10px] font-bold tabular-nums"
                              :title="`${radio.unsavedCount} unsaved changes`"
                            >
                              <span class="size-1.5 shrink-0 rounded-full bg-current" />
                              {{ radio.unsavedCount }}
                            </span>
                          </span>
                          <span
                            class="v4-sidebar-open-radio-status mt-0.5 flex min-w-0 items-center flex-nowrap gap-1 overflow-hidden text-[11px] font-semibold whitespace-nowrap"
                          >
                            <span
                              v-if="radio.live"
                              class="v4-status-live inline-flex shrink-0 items-center gap-1 px-1.5 py-px"
                            >
                              <UIcon name="i-lucide-check-circle" class="size-3" />
                              Live
                            </span>
                            <span v-else class="inline-flex shrink-0 items-center gap-1 text-muted">
                              <UIcon name="i-lucide-circle-off" class="size-3" />
                              Offline
                            </span>
                            <span v-if="radio.hiddenOnSidebar" class="shrink-0 text-muted">· Hidden</span>
                          </span>
                        </span>
                      </button>
                      <div class="v4-sidebar-open-radio-actions shrink-0">
                        <div class="v4-sidebar-open-radio-actions-line1">
                          <UTooltip
                            :text="
                              radio.soloRestoreActive && radio.rowState !== 'hidden'
                                ? '⌥-click to restore visibility'
                                : radio.canHide
                                  ? 'Hide pane (⌥-click to solo)'
                                  : 'At least one pane must stay visible'
                            "
                          >
                            <UButton
                              class="v4-sidebar-open-radio-eye v4-focus-ring"
                              :icon="radio.rowState === 'hidden' ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                              color="neutral"
                              variant="ghost"
                              size="xs"
                              :disabled="!radio.canHide && radio.rowState !== 'hidden' && !soloRestoreActive"
                              :aria-label="radio.rowState === 'hidden' ? 'Show pane' : 'Hide pane'"
                              @click.stop="onEyeClick(radio.id, $event)"
                            />
                          </UTooltip>
                        </div>
                        <div class="v4-sidebar-open-radio-actions-line2">
                          <div class="v4-sidebar-open-radio-trailing">
                            <span
                              v-if="radio.shortcutHint"
                              class="v4-sidebar-radio-shortcut-hint font-mono text-[11px] font-medium tabular-nums text-muted"
                            >
                              {{ radio.shortcutHint }}
                            </span>
                            <div class="v4-sidebar-radio-popout-slot">
                              <UTooltip
                                :text="
                                  radio.shortcutHint
                                    ? `Pop out to window · ${radio.shortcutHint}`
                                    : 'Pop out to window'
                                "
                              >
                                <UButton
                                  class="v4-sidebar-radio-popout v4-focus-ring v4-touch-target"
                                  icon="i-lucide-external-link"
                                  color="neutral"
                                  variant="ghost"
                                  size="sm"
                                  aria-label="Pop out radio"
                                  @click.stop="void popoutRadio(radio.id, radio.name)"
                                />
                              </UTooltip>
                            </div>
                          </div>
                        </div>
                      </div>
                      </div>
                    </div>
                  </div>
                </li>
              </ul>
            </template>
          </li>
        </ul>
      </div>
    </nav>

    <footer class="shrink-0 border-t px-2.5 py-2.5" style="border-color: color-mix(in srgb, var(--v4-control-border) 55%, transparent)">
      <button
        type="button"
        class="v4-focus-ring flex h-[34px] w-full items-center justify-between rounded-lg px-2 text-[13px] font-medium text-highlighted hover:bg-default/60"
        @click="void router.push('/preferences')"
      >
        <span class="inline-flex items-center gap-2">
          <UIcon name="i-lucide-settings" class="size-4" />
          Preferences
        </span>
        <span class="text-[11px] text-muted">{{ shortcutPrefs }}</span>
      </button>
      <div class="mt-1 flex items-center justify-between px-2 text-[11.5px] text-muted">
        <span class="font-semibold text-highlighted">{{ APP_NAME }}</span>
        <UTooltip :text="versionBadgeTooltip">
          <NuxtLink
            to="/whats-new"
            class="v4-focus-ring rounded border px-1.5 py-0.5 text-[11px] font-semibold text-highlighted"
            style="border-color: var(--v4-control-border); background: var(--v4-main-bg)"
          >
            {{ versionBadgeLabel }}
          </NuxtLink>
        </UTooltip>
      </div>
    </footer>
  </aside>
</template>
